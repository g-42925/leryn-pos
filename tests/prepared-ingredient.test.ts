import test from "node:test"
import assert from "node:assert/strict"
import { isPreparedIngredientBelowRawCost } from "../lib/prepared-cost-warning.ts"

test("prepared ingredient HPP warning ignores yield above 100%", () => {
  assert.equal(isPreparedIngredientBelowRawCost(80, 100, 100), true)
  assert.equal(isPreparedIngredientBelowRawCost(80, 100, 75), true)
  assert.equal(isPreparedIngredientBelowRawCost(80, 100, 100.01), false)
  assert.equal(isPreparedIngredientBelowRawCost(80, 100), true)
  assert.equal(isPreparedIngredientBelowRawCost(100, 100, 100), false)
})