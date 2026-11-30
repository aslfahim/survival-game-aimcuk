// Duneheart — the 5-slot inventory and crafting. One clear job: hold what
// the player carries, spend it on recipes, and answer what can be built.

import { RECIPES } from './config.js';

// The five things a survivor carries. Order is the HUD's slot order.
export const SLOTS = ['fruit', 'water', 'wood', 'stone', 'fiber'];

export const SLOT_INFO = {
  fruit: { name: 'Cactus Fruit', icon: '●', color: '#e4576b', hint: 'Eat: +26 hunger (press F)' },
  water: { name: 'Water Skin', icon: '◆', color: '#4db8e8', hint: 'Drink: +38 thirst (press Q)' },
  wood: { name: 'Palm Wood', icon: '▬', color: '#b07a3e', hint: 'Builds tents, wells, fires' },
  stone: { name: 'Stone', icon: '▲', color: '#9aa0a8', hint: 'Builds wells and campfires' },
  fiber: { name: 'Dry Fiber', icon: '≋', color: '#d9c06a', hint: 'Builds tents and torches' },
};

export function createInventory() {
  const items = {};
  for (const slot of SLOTS) items[slot] = 0;
  return items;
}

export function addItem(inventory, kind, amount) {
  inventory[kind] = (inventory[kind] || 0) + amount;
}

export function totalCarried(inventory) {
  let n = 0;
  for (const slot of SLOTS) n += inventory[slot];
  return n;
}

export function canAfford(inventory, cost) {
  for (const [kind, amount] of Object.entries(cost)) {
    if ((inventory[kind] || 0) < amount) return false;
  }
  return true;
}

export function spend(inventory, cost) {
  if (!canAfford(inventory, cost)) return false;
  for (const [kind, amount] of Object.entries(cost)) inventory[kind] -= amount;
  return true;
}

export function missingFor(inventory, cost) {
  const missing = [];
  for (const [kind, amount] of Object.entries(cost)) {
    const have = inventory[kind] || 0;
    if (have < amount) missing.push(`${amount - have} more ${SLOT_INFO[kind].name}`);
  }
  return missing;
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

export function recipeByKey(key) {
  return RECIPES.find((r) => r.key === key) || null;
}

// Crafting a recipe spends its cost and returns the recipe, or null.
export function craft(inventory, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return null;
  if (!spend(inventory, recipe.cost)) return null;
  return recipe;
}
