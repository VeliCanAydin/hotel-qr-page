import { ThemeProvider } from "@/components/theme-provider"
import { HMRBodyUnlocker } from "@/components/hmr-body-unlocker"

export function RootProviders({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        {children}
      </ThemeProvider>
      <HMRBodyUnlocker />
    </>
  )
}
