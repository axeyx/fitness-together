import { exercises } from '../../backend/app/Journal/catalogue.json'

function normalize(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

const names = new Map(exercises.map((name) => [name.toLowerCase(), name]))
const index = exercises
  .filter((name) => name !== 'Other')
  .map((name) => ({ name, text: normalize(name) }))

export function exerciseName(value: string) {
  const name = names.get(value.trim().toLowerCase())
  if (!name) throw Error('Choose an exercise from the list or select Other.')
  return name
}

export function searchExercises(query: string) {
  const text = normalize(query)
  if (!text) return ['Other']
  const words = text.split(' ')
  const results = index.filter((item) =>
    words.every((word) => item.text.includes(word)),
  )
  // Prefer a complete match, then a prefix, then shorter names.
  const rank = (key: string) => key === text ? 0 : key.startsWith(text) ? 1 : 2
  results.sort((a, b) => rank(a.text) - rank(b.text) || a.text.length - b.text.length)
  return [...results.slice(0, 8).map((item) => item.name), 'Other']
}
