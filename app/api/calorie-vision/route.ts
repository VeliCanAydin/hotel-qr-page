import { after, NextRequest, NextResponse } from 'next/server';
import { verifySession } from '@/lib/auth';
import { detectImageType } from '@/lib/image-validation';
import { recordAnalyticsMetrics } from '@/lib/analytics-store';

/**
 * FastAPI /api/v1/analyze endpoint'inden dönen yapı.
 * Bu tip, backend'den gelen JSON'u tanımlar.
 */
interface MacroNutrients {
    calories_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g?: number | null;
    sugar_g?: number | null;
    sodium_mg?: number | null;
    saturated_fat_g?: number | null;
}

interface ConfidenceInterval {
    min_calories: number;
    max_calories: number;
    overall_confidence: number;
    confidence_label: string;
}

interface DetectedFoodItem {
    food_name: string;
    food_name_en?: string | null;
    estimated_weight_g?: number | null;
    portion_description?: string | null;
    confidence: number;
    usda_fdc_id?: number | null;
    usda_verified: boolean;
    nutrition?: MacroNutrients | null;
}

interface BackendDetectedFood {
    name?: string | null;
    name_en?: string | null;
    estimated_weight_g?: number | null;
    portion_description?: string | null;
    confidence?: number | null;
    calories_kcal?: number | null;
    protein_g?: number | null;
    carbs_g?: number | null;
    fat_g?: number | null;
}

interface NutritionAnalysisResult {
    detected_foods: DetectedFoodItem[];
    total_nutrition: MacroNutrients;
    confidence_interval: ConfidenceInterval;
    model_used: string;
    processing_time_ms: number;
    analysis_notes?: string | null;
    analyzed_at: string;
}

export async function POST(request: NextRequest) {
    const startedAt = Date.now();
    try {
        // Security: Ensure the request comes from an authenticated guest or staff session
        const session = await verifySession();
        if (!session) {
            return NextResponse.json(
                { error: 'Oturum açılması gerekmektedir.' },
                { status: 401 }
            );
        }

        const { image_base64, language } = await request.json();

        if (typeof image_base64 !== 'string' || !image_base64.trim()) {
            return NextResponse.json(
                { error: 'image_base64 alanı zorunludur.' },
                { status: 400 }
            );
        }

        const calorieApiUrl = process.env.CALORIE_API_URL || 'http://localhost:8000/api/v1/analyze';

        // base64 → Buffer → Blob dönüşümü (multipart/form-data için)
        const cleanBase64 = image_base64.replace(/^data:[^;]+;base64,/, '');
        const imageBuffer = Buffer.from(cleanBase64, 'base64');
        if (imageBuffer.length === 0) {
            return NextResponse.json(
                { error: 'Geçersiz görsel verisi.' },
                { status: 400 }
            );
        }
        if (imageBuffer.length > 5 * 1024 * 1024) {
            return NextResponse.json(
                { error: 'Görsel boyutu çok büyük (maksimum 5 MB).' },
                { status: 413 }
            );
        }

        const detected = detectImageType(new Uint8Array(imageBuffer));
        if (!detected) {
            return NextResponse.json(
                { error: 'Geçerli bir görsel dosyası yükleyin.' },
                { status: 400 }
            );
        }

        const imageBlob = new Blob([imageBuffer], { type: detected.mime });

        const formData = new FormData();
        formData.append('image', imageBlob, `upload.${detected.ext}`);
        formData.append('language', language || 'tr');

        // FastAPI'nin gerçek analiz endpoint'i
        const response = await fetch(calorieApiUrl, {
            method: 'POST',
            body: formData,
            signal: AbortSignal.timeout(30_000),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(`FastAPI error ${response.status}: ${errorBody}`);
        }

        const backendData = await response.json();

        // 1. Map each food item to the expected DetectedFoodItem structure
        const detectedFoods: DetectedFoodItem[] = (backendData.detected_foods || []).map((food: BackendDetectedFood) => {
            return {
                food_name: food.name || 'Bilinmeyen Yemek',
                food_name_en: food.name_en || null,
                estimated_weight_g: food.estimated_weight_g || null,
                portion_description: food.portion_description || null,
                confidence: food.confidence || 0.8,
                usda_fdc_id: null,
                usda_verified: false,
                nutrition: {
                    calories_kcal: food.calories_kcal || 0.0,
                    protein_g: food.protein_g || 0.0,
                    carbs_g: food.carbs_g || 0.0,
                    fat_g: food.fat_g || 0.0,
                    fiber_g: null,
                    sugar_g: null,
                    sodium_mg: null,
                    saturated_fat_g: null
                }
            };
        });

        // 2. Sum up totals across all items
        const totalCalories = detectedFoods.reduce((sum, f) => sum + (f.nutrition?.calories_kcal || 0), 0);
        const totalProtein = detectedFoods.reduce((sum, f) => sum + (f.nutrition?.protein_g || 0), 0);
        const totalCarbs = detectedFoods.reduce((sum, f) => sum + (f.nutrition?.carbs_g || 0), 0);
        const totalFat = detectedFoods.reduce((sum, f) => sum + (f.nutrition?.fat_g || 0), 0);

        const totalNutrition: MacroNutrients = {
            calories_kcal: Math.round(totalCalories),
            protein_g: Math.round(totalProtein),
            carbs_g: Math.round(totalCarbs),
            fat_g: Math.round(totalFat),
            fiber_g: null,
            sugar_g: null,
            sodium_mg: null,
            saturated_fat_g: null
        };

        // 3. Compute confidence interval (mocked using the backend fields)
        const avgConfidence = detectedFoods.length > 0
            ? detectedFoods.reduce((sum, f) => sum + f.confidence, 0) / detectedFoods.length
            : 0.8;

        const qualityModifier = { excellent: 1.0, good: 0.95, fair: 0.85, poor: 0.70 };
        const adjustedConfidence = avgConfidence * (qualityModifier[backendData.image_quality as keyof typeof qualityModifier] || 0.85);

        let confidenceLabel = 'Orta';
        let uncertainty = 0.20;
        if (adjustedConfidence >= 0.85) {
            confidenceLabel = 'Yüksek';
            uncertainty = 0.10;
        } else if (adjustedConfidence < 0.60) {
            confidenceLabel = 'Düşük';
            uncertainty = 0.35;
        }

        const margin = totalCalories * uncertainty;

        const confidenceInterval: ConfidenceInterval = {
            min_calories: Math.max(0, Math.round(totalCalories - margin)),
            max_calories: Math.round(totalCalories + margin),
            overall_confidence: adjustedConfidence,
            confidence_label: confidenceLabel
        };

        const processingTimeMs =
            typeof backendData.processing_time_ms === 'number'
                ? backendData.processing_time_ms
                : Date.now() - startedAt;
        const modelUsed =
            typeof backendData.model_used === 'string' && backendData.model_used
                ? backendData.model_used
                : 'unknown';

        // 4. Assemble final NutritionAnalysisResult
        const mappedResult: NutritionAnalysisResult = {
            detected_foods: detectedFoods,
            total_nutrition: totalNutrition,
            confidence_interval: confidenceInterval,
            model_used: modelUsed,
            processing_time_ms: processingTimeMs,
            analysis_notes: backendData.analysis_notes || null,
            analyzed_at: new Date().toISOString()
        };

        console.log(
            `[calorie-vision] latency_ms=${processingTimeMs} foods=${detectedFoods.length} calories=${totalNutrition.calories_kcal}`
        );

        after(async () => {
            await recordAnalyticsMetrics([
                { metricType: 'calorie_usage', dimension: 'latency_ms', locale: 'all', count: 1, valueSum: processingTimeMs },
            ]);
        });

        return NextResponse.json(mappedResult);

    } catch (error) {
        after(async () => {
            await recordAnalyticsMetrics([
                { metricType: 'calorie_usage', dimension: 'error', locale: 'all', count: 1, valueSum: 0 },
            ]);
        });

        if (
            error instanceof Error &&
            (error.name === 'TimeoutError' || error.name === 'AbortError')
        ) {
            console.error('AI Calorie Vision API Timeout:', error);
            return NextResponse.json(
                { error: 'AI Vision servisi zaman aşımına uğradı. Lütfen tekrar deneyin.' },
                { status: 504 }
            );
        }

        console.error('AI Calorie Vision API Error:', error);

        return NextResponse.json(
            {
                error: 'AI Vision servisiyle bağlantı kurulamadı. Lütfen tekrar deneyin.',
            },
            { status: 500 }
        );
    }
}
