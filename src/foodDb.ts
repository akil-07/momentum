import type { SavedFood } from './store'

export interface FoodDbItem {
  id: string
  name: string
  portion: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  tags?: string
  saved?: boolean
}

// Per-serving reference values (Indian & everyday fitness staples)
export const FOOD_DB: FoodDbItem[] = [
  // Breakfast & South Indian
  { id: 'db-idli', name: 'Idli', portion: '1 piece (40g)', kcal: 58, protein: 2, carbs: 12, fat: 0, tags: 'south indian steamed rice' },
  { id: 'db-dosa', name: 'Plain Dosa', portion: '1 medium (80g)', kcal: 133, protein: 3, carbs: 23, fat: 3, tags: 'south indian crepe' },
  { id: 'db-masala-dosa', name: 'Masala Dosa', portion: '1 medium (160g)', kcal: 320, protein: 6, carbs: 48, fat: 11, tags: 'south indian potato' },
  { id: 'db-rava-dosa', name: 'Rava Dosa', portion: '1 medium (100g)', kcal: 210, protein: 4, carbs: 32, fat: 7 },
  { id: 'db-uttapam', name: 'Onion Uttapam', portion: '1 medium (120g)', kcal: 215, protein: 5, carbs: 35, fat: 6 },
  { id: 'db-pongal', name: 'Ven Pongal', portion: '1 bowl (200g)', kcal: 310, protein: 8, carbs: 42, fat: 12, tags: 'ghee khara' },
  { id: 'db-upma', name: 'Rava Upma', portion: '1 bowl (180g)', kcal: 245, protein: 6, carbs: 38, fat: 8 },
  { id: 'db-poha', name: 'Kanda Poha', portion: '1 bowl (150g)', kcal: 210, protein: 4, carbs: 36, fat: 5 },
  { id: 'db-vada', name: 'Medu Vada', portion: '1 piece (45g)', kcal: 135, protein: 4, carbs: 14, fat: 7 },
  { id: 'db-sambar', name: 'Sambar', portion: '1 katori (150ml)', kcal: 95, protein: 4, carbs: 14, fat: 2 },
  { id: 'db-chutney', name: 'Coconut Chutney', portion: '2 tbsp (30g)', kcal: 85, protein: 1, carbs: 3, fat: 8 },
  { id: 'db-parotta', name: 'Malabar Parotta', portion: '1 piece (90g)', kcal: 290, protein: 6, carbs: 42, fat: 11 },

  // Breads & North Indian
  { id: 'db-chapati', name: 'Chapati / Phulka (no ghee)', portion: '1 piece (35g)', kcal: 85, protein: 3, carbs: 17, fat: 1, tags: 'roti wheat' },
  { id: 'db-chapati-ghee', name: 'Chapati with Ghee', portion: '1 piece (38g)', kcal: 115, protein: 3, carbs: 17, fat: 4, tags: 'roti' },
  { id: 'db-aloo-paratha', name: 'Aloo Paratha', portion: '1 piece (120g)', kcal: 290, protein: 6, carbs: 42, fat: 11 },
  { id: 'db-naan', name: 'Butter Naan', portion: '1 piece (90g)', kcal: 285, protein: 7, carbs: 45, fat: 8 },
  { id: 'db-puri', name: 'Puri', portion: '1 piece (30g)', kcal: 105, protein: 2, carbs: 13, fat: 5 },

  // Rice & Biryanis
  { id: 'db-white-rice', name: 'Cooked White Rice', portion: '1 cup (160g)', kcal: 205, protein: 4, carbs: 45, fat: 0, tags: 'steamed chawal' },
  { id: 'db-brown-rice', name: 'Cooked Brown Rice', portion: '1 cup (160g)', kcal: 185, protein: 4, carbs: 39, fat: 1 },
  { id: 'db-jeera-rice', name: 'Jeera Rice', portion: '1 cup (170g)', kcal: 255, protein: 4, carbs: 44, fat: 6 },
  { id: 'db-curd-rice', name: 'Curd Rice', portion: '1 bowl (220g)', kcal: 260, protein: 7, carbs: 42, fat: 6 },
  { id: 'db-chicken-biryani', name: 'Chicken Biryani (Restaurant)', portion: '300g serving', kcal: 540, protein: 24, carbs: 58, fat: 22 },
  { id: 'db-veg-biryani', name: 'Veg Biryani', portion: '300g serving', kcal: 420, protein: 9, carbs: 64, fat: 14 },

  // Protein Staples (Eggs, Chicken, Fish, Paneer, Dal, Whey)
  { id: 'db-boiled-egg', name: 'Boiled Egg (Whole)', portion: '1 large (50g)', kcal: 75, protein: 6, carbs: 1, fat: 5 },
  { id: 'db-egg-white', name: 'Egg White', portion: '1 large (33g)', kcal: 17, protein: 4, carbs: 0, fat: 0 },
  { id: 'db-omelette-2', name: '2-Egg Omelette (light oil)', portion: '2 eggs', kcal: 190, protein: 13, carbs: 2, fat: 14 },
  { id: 'db-chicken-breast', name: 'Grilled Chicken Breast', portion: '100g cooked', kcal: 165, protein: 31, carbs: 0, fat: 4 },
  { id: 'db-chicken-tandoori', name: 'Tandoori Chicken', portion: '1 leg quarter (180g)', kcal: 270, protein: 32, carbs: 3, fat: 14 },
  { id: 'db-chicken-curry', name: 'Chicken Curry (Homestyle)', portion: '1 bowl (200g)', kcal: 295, protein: 26, carbs: 8, fat: 17 },
  { id: 'db-butter-chicken', name: 'Butter Chicken', portion: '1 bowl (220g)', kcal: 410, protein: 25, carbs: 14, fat: 28 },
  { id: 'db-fish-grilled', name: 'Grilled Fish Fillet', portion: '100g cooked', kcal: 140, protein: 26, carbs: 0, fat: 3 },
  { id: 'db-paneer-raw', name: 'Paneer (Cottage Cheese)', portion: '100g', kcal: 265, protein: 18, carbs: 3, fat: 20 },
  { id: 'db-paneer-bhurji', name: 'Paneer Bhurji', portion: '1 bowl (150g)', kcal: 330, protein: 20, carbs: 8, fat: 24 },
  { id: 'db-palak-paneer', name: 'Palak Paneer', portion: '1 bowl (200g)', kcal: 280, protein: 15, carbs: 10, fat: 20 },
  { id: 'db-dal', name: 'Dal Tadka / Yellow Dal', portion: '1 katori (150g)', kcal: 155, protein: 8, carbs: 20, fat: 5 },
  { id: 'db-rajma', name: 'Rajma Masala', portion: '1 katori (150g)', kcal: 185, protein: 9, carbs: 26, fat: 5 },
  { id: 'db-chole', name: 'Chole / Chana Masala', portion: '1 katori (150g)', kcal: 210, protein: 9, carbs: 28, fat: 7 },
  { id: 'db-soya', name: 'Soya Chunks (Boiled)', portion: '50g dry', kcal: 172, protein: 26, carbs: 16, fat: 0 },
  { id: 'db-whey', name: 'Whey Protein Scoop', portion: '1 scoop (30g)', kcal: 120, protein: 24, carbs: 3, fat: 1 },

  // Dairy & Sides
  { id: 'db-curd', name: 'Plain Curd / Dahi', portion: '1 katori (150g)', kcal: 95, protein: 5, carbs: 7, fat: 5, tags: 'yogurt' },
  { id: 'db-raita', name: 'Cucumber Raita', portion: '1 small bowl (120g)', kcal: 75, protein: 4, carbs: 6, fat: 4 },
  { id: 'db-milk', name: 'Toned Milk', portion: '1 glass (250ml)', kcal: 150, protein: 8, carbs: 12, fat: 7 },
  { id: 'db-buttermilk', name: 'Buttermilk / Chaas', portion: '1 glass (250ml)', kcal: 45, protein: 2, carbs: 5, fat: 1 },
  { id: 'db-salad', name: 'Cucumber Tomato Salad (Kachumber)', portion: '1 bowl (150g)', kcal: 35, protein: 1, carbs: 7, fat: 0 },

  // Oats, Fruits, Nuts & Snacks
  { id: 'db-oats', name: 'Rolled Oats (Dry)', portion: '50g', kcal: 190, protein: 7, carbs: 33, fat: 3 },
  { id: 'db-pb', name: 'Peanut Butter', portion: '1 tbsp (16g)', kcal: 95, protein: 4, carbs: 3, fat: 8 },
  { id: 'db-almonds', name: 'Almonds', portion: '10 pieces (12g)', kcal: 70, protein: 3, carbs: 2, fat: 6 },
  { id: 'db-banana', name: 'Banana', portion: '1 medium (118g)', kcal: 105, protein: 1, carbs: 27, fat: 0 },
  { id: 'db-apple', name: 'Apple', portion: '1 medium (180g)', kcal: 95, protein: 0, carbs: 25, fat: 0 },
  { id: 'db-samosa', name: 'Samosa', portion: '1 piece (60g)', kcal: 185, protein: 3, carbs: 21, fat: 10 },
  { id: 'db-maggi', name: 'Maggi Masala Noodles', portion: '1 pack (70g)', kcal: 300, protein: 6, carbs: 43, fat: 11 },
  { id: 'db-chai', name: 'Masala Chai (with milk & sugar)', portion: '1 cup (150ml)', kcal: 85, protein: 2, carbs: 11, fat: 3, tags: 'tea' },
  { id: 'db-black-coffee', name: 'Black Coffee (no sugar)', portion: '1 cup (200ml)', kcal: 5, protein: 0, carbs: 1, fat: 0 },
  { id: 'db-shawarma', name: 'Chicken Shawarma Roll', portion: '1 roll (250g)', kcal: 460, protein: 24, carbs: 42, fat: 21 },
]

export function searchFoodDb(query: string, savedFoods: SavedFood[] = []): FoodDbItem[] {
  const savedItems: FoodDbItem[] = savedFoods
    .filter(f => !f.del)
    .map(f => ({
      id: f.id,
      name: f.name,
      portion: f.portion,
      kcal: f.kcal,
      protein: f.protein,
      carbs: f.carbs,
      fat: f.fat,
      tags: f.keywords,
      saved: true,
    }))

  const all = [...savedItems, ...FOOD_DB]
  const q = query.trim().toLowerCase()
  if (!q) return all.slice(0, 14)

  const terms = q.split(/\s+/).filter(Boolean)
  return all
    .filter(item => {
      const hay = `${item.name} ${item.portion} ${item.tags || ''}`.toLowerCase()
      return terms.every(t => hay.includes(t))
    })
    .slice(0, 20)
}
