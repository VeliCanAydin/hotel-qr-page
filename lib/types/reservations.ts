export type Reservation = {
  id: number
  reservationCode: string
  roomNumber: string
  surname: string
  guestName: string
  roomType: string
  boardType: string
  status: string
  checkIn: string
  checkOut: string
  adults: number
  children: number
  floor: number
  view: string
  bedType: string
  email: string
  phone: string
  notes: string
  locale: string
  createdAt: Date
}

export type ReservationInput = {
  roomNumber: string
  surname: string
  guestName: string
  roomType: string
  boardType: string
  checkIn: string
  checkOut: string
  adults: number
  children: number
  floor: number
  view: string
  bedType: string
  email: string
  phone: string
  notes: string
}

export type ReservationStatus = 'confirmed' | 'checked-in' | 'checked-out'
