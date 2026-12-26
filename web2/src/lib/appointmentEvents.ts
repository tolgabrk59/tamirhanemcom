'use client'
import { useEffect } from 'react'
import type { Socket } from 'socket.io-client'
import type { Account } from './business-selection'
import { token } from './mobil'

export const appointmentRefresh = 'th-appointment-refresh'
/** The backend's weather:updated row for the wash home's weather card (weatherFromPush projects it). */
export const weatherUpdated = 'th-weather-updated'

// Expo CarWashMyAppointments. Treat messages as invalidations, never as authorized records.
const events = [
  'newNotification',
  'appointment:created', 'appointment:updated', 'appointmentUpdated', 'appointment:dateMatched',
  'appointment:accepted', 'appointment:offered', 'appointment:offerAccepted',
  'appointment:offerRejected', 'offer:updated', 'appointment:noShow',
  'appointment:completed', 'appointment:cancelled', 'appointment:rejected',
  'appointment:processStarted', 'appointment:vehicleReady', 'appointment:progressUpdated',
  'appointment:vehicleReceived', 'appointment:reportDelay', 'appointment:confirmAttendance',
  'appointment:autoNoShow', 'appointment:customerNoShow', 'appointment:customerClaimedDelivery',
  'appointment:customerReportProgress', 'appointment:completionConfirmed', 'appointment:issue_reported',
]

export function useAppointmentEvents(account: Account | null) {
  useEffect(() => {
    const jwt = token()
    if (!account || !jwt) return
    const userId = account.id
    const serviceId = account.service?.id
    let active = true
    let socket: Socket | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let inboxTimer: ReturnType<typeof setTimeout> | undefined
    const current = () => active && token() === jwt
    function schedule() {
      clearTimeout(timer)
      if (document.hidden || !current()) return
      timer = setTimeout(() => {
        if (current() && !document.hidden) {
          window.dispatchEvent(new Event(appointmentRefresh))
          window.dispatchEvent(new Event('th-inbox-push'))
        }
      }, 300)
    }

    async function connect() {
      const { io } = await import('socket.io-client')
      if (!current()) return
      const client = io('https://api.tamirhanem.net', {
        autoConnect: false, transports: ['websocket', 'polling'], tryAllTransports: true,
        reconnectionAttempts: 10, reconnectionDelay: 1000,
        auth: done => done(current() ? { token: jwt } : {}),
      })
      socket = client
      client.on('connect', () => {
        if (!current()) return client.disconnect()
        client.emit('joinRoom', { userId, serviceId })
        schedule()
      })
      for (const name of events) client.on(name, schedule)
      // Mobile WeatherSection.tsx:170-186: the pushed row replaces the shown weather. One weather row serves the whole
      // platform and goes to every connected socket (api/weather/services/weather.js:297), so the row is forwarded as is;
      // it is not an appointment change and schedules no refresh.
      client.on('weather:updated', (payload: unknown) => {
        if (current()) window.dispatchEvent(new CustomEvent(weatherUpdated, { detail: payload }))
      })
      // A read-state update is not a booking change. Ignore the socket payload
      // and refresh from the authenticated inbox after any burst of updates.
      client.on('notificationUpdated', () => {
        clearTimeout(inboxTimer)
        if (!current() || document.hidden) return
        inboxTimer = setTimeout(() => {
          if (current() && !document.hidden) window.dispatchEvent(new Event('th-inbox-updated'))
        }, 300)
      })
      client.connect()
    }
    void connect().catch(() => { /* Push, focus and manual refresh remain available. */ })
    window.addEventListener('focus', schedule)
    window.addEventListener('online', schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(inboxTimer)
      socket?.removeAllListeners()
      socket?.disconnect()
      window.removeEventListener('focus', schedule)
      window.removeEventListener('online', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [account])
}
