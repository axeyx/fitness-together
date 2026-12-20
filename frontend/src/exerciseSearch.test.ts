import { expect, it } from 'vitest'
import { exercises } from '../../backend/app/Journal/catalogue.json'
import { exerciseName, searchExercises } from './exerciseSearch'

it('finds each bundled name and accepts only complete catalogue choices', () => {
  expect(new Set(exercises).size).toBe(898)
  for (const name of exercises) {
    expect(searchExercises(name)).toContain(name)
    expect(exerciseName(name)).toBe(name)
  }
  expect(exerciseName(' leg PRESS ')).toBe('Leg Press')
  expect(() => exerciseName('press leg')).toThrow()
})

it('matches partial words in any order and ignores case and punctuation', () => {
  expect(searchExercises('press DUMB')[0]).toBe('Dumbbell Bench Press')
  expect(searchExercises('press leg')[0]).toBe('Leg Press')
  expect(searchExercises('close grip bench')).toContain('Close-Grip Barbell Bench Press')
  expect(searchExercises('rowing stationary')).toContain('Rowing, Stationary')
  expect(searchExercises('unknown name')).toEqual(['Other'])
  expect(searchExercises('press')).toHaveLength(9)
})
