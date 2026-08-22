import { NextResponse } from 'next/server'

type NominatimResult = {
  lat: string
  lon: string
  display_name?: string
}

type OverpassElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

type OverpassResponse = { elements: OverpassElement[] }

type Specialist = {
  name: string
  specialty: string
  address: string
  phone: string | null
  website: string | null
  openingHours: string | null
  lat: number
  lon: number
  distanceKm: number
  facilityType: string
}

const specialties: Record<string, { label: string; keywords: string[] }> = {
  cardiology: { label: 'Cardiologist', keywords: ['cardiology', 'cardiologist', 'heart'] },
  dermatology: { label: 'Dermatologist', keywords: ['dermatology', 'dermatologist', 'skin'] },
  neurology: { label: 'Neurologist', keywords: ['neurology', 'neurologist'] },
  orthopedics: { label: 'Orthopedic doctor', keywords: ['orthopaedics', 'orthopedics', 'orthopaedic', 'orthopedic', 'bone'] },
  pediatrics: { label: 'Pediatrician', keywords: ['paediatrics', 'pediatrics', 'paediatrician', 'pediatrician', 'child'] },
  gynecology: { label: 'Gynecologist', keywords: ['gynaecology', 'gynecology', 'gynaecologist', 'gynecologist', 'obstetrics'] },
  ophthalmology: { label: 'Eye doctor', keywords: ['ophthalmology', 'ophthalmologist', 'eye'] },
  general: { label: 'General physician', keywords: ['general', 'general practice', 'family medicine'] },
}

const NOMINATIM_HEADERS = { 'User-Agent': 'Carewise medical assistant specialist finder (contact: support@carewise.app)' }

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

async function geocodePin(pin: string): Promise<{ lat: number; lon: number } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&country=India&postalcode=${encodeURIComponent(pin)}`
  const response = await fetch(url, { headers: NOMINATIM_HEADERS, next: { revalidate: 3600 } })
  if (!response.ok) return null
  const results = (await response.json()) as NominatimResult[]
  if (!results.length) return null
  return { lat: parseFloat(results[0].lat), lon: parseFloat(results[0].lon) }
}

function buildAddress(tags: Record<string, string>): string {
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'] || tags['addr:place'],
    tags['addr:suburb'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:postcode'],
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Exact address unavailable — check the map location.'
}

async function queryOverpass(lat: number, lon: number, radiusMeters: number): Promise<OverpassElement[]> {
  const query = `
    [out:json][timeout:25];
    (
      node["amenity"="doctors"](around:${radiusMeters},${lat},${lon});
      way["amenity"="doctors"](around:${radiusMeters},${lat},${lon});
      node["amenity"="clinic"](around:${radiusMeters},${lat},${lon});
      way["amenity"="clinic"](around:${radiusMeters},${lat},${lon});
      node["amenity"="hospital"](around:${radiusMeters},${lat},${lon});
      way["amenity"="hospital"](around:${radiusMeters},${lat},${lon});
      node["healthcare"](around:${radiusMeters},${lat},${lon});
      way["healthcare"](around:${radiusMeters},${lat},${lon});
    );
    out center tags;
  `
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: `data=${encodeURIComponent(query)}`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...NOMINATIM_HEADERS },
    next: { revalidate: 300 },
  })
  if (!response.ok) throw new Error('Provider directory is unavailable right now.')
  const data = (await response.json()) as OverpassResponse
  return data.elements || []
}

function matchesSpecialty(tags: Record<string, string>, keywords: string[]): boolean {
  const haystack = [
    tags['healthcare:speciality'],
    tags['healthcare:speciality:en'],
    tags['medical_system'],
    tags['name'],
    tags['description'],
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return keywords.some((keyword) => haystack.includes(keyword))
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { pin?: string; specialty?: string }
    const pin = body.pin?.trim()
    const specialtyKey = body.specialty?.trim().toLowerCase()

    if (!pin || !/^\d{6}$/.test(pin)) {
      return NextResponse.json({ error: 'Enter a valid 6-digit Indian PIN code.' }, { status: 400 })
    }
    if (!specialtyKey || !specialties[specialtyKey]) {
      return NextResponse.json({ error: 'Choose a medical specialty.' }, { status: 400 })
    }

    const center = await geocodePin(pin)
    if (!center) {
      return NextResponse.json({ error: 'Could not locate that PIN code. Please check and try again.' }, { status: 404 })
    }

    const { label, keywords } = specialties[specialtyKey]

    // Expand search radius progressively until we have enough results.
    let elements: OverpassElement[] = []
    for (const radius of [5000, 10000, 20000]) {
      elements = await queryOverpass(center.lat, center.lon, radius)
      if (elements.length >= 5) break
    }

    const seen = new Set<string>()
    const specialistMatches: Specialist[] = []
    const generalMatches: Specialist[] = []

    for (const element of elements) {
      const tags = element.tags || {}
      const lat = element.lat ?? element.center?.lat
      const lon = element.lon ?? element.center?.lon
      if (lat === undefined || lon === undefined) continue

      const name = tags.name || tags['name:en'] || `${label} clinic`
      const dedupeKey = `${name}-${lat.toFixed(3)}-${lon.toFixed(3)}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)

      const entry: Specialist = {
        name,
        specialty: tags['healthcare:speciality'] || tags['healthcare:speciality:en'] || (matchesSpecialty(tags, keywords) ? label : 'General / multi-specialty'),
        address: buildAddress(tags),
        phone: tags.phone || tags['contact:phone'] || null,
        website: tags.website || tags['contact:website'] || null,
        openingHours: tags.opening_hours || null,
        lat,
        lon,
        distanceKm: Math.round(haversineKm(center.lat, center.lon, lat, lon) * 10) / 10,
        facilityType: tags.amenity || tags.healthcare || 'clinic',
      }

      if (matchesSpecialty(tags, keywords)) {
        specialistMatches.push(entry)
      } else {
        generalMatches.push(entry)
      }
    }

    specialistMatches.sort((a, b) => a.distanceKm - b.distanceKm)
    generalMatches.sort((a, b) => a.distanceKm - b.distanceKm)

    // Prefer exact specialty matches, then fill remaining slots with nearby
    // general clinics/hospitals so the user always gets a usable list.
    const combined = [...specialistMatches, ...generalMatches].slice(0, 15)

    if (!combined.length) {
      return NextResponse.json({
        error: `No ${label.toLowerCase()}s or clinics found in OpenStreetMap data near ${pin}. Try a nearby PIN code or a larger town.`,
      }, { status: 404 })
    }

    return NextResponse.json({
      pin,
      specialty: label,
      center,
      exactSpecialtyCount: specialistMatches.length,
      results: combined,
      source: 'OpenStreetMap (Nominatim + Overpass)',
      note: 'Listings come from community-maintained map data and may be incomplete or outdated. Call ahead to confirm details.',
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to find nearby specialists right now.' },
      { status: 502 },
    )
  }
}