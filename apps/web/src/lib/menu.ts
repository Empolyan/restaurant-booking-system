import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/** The 14 allergens that restaurants in the EU have to declare, in the order of the law. */
export const allergens = {
  gluten: msg`gluten`,
  crustaceans: msg`crustaceans`,
  eggs: msg`eggs`,
  fish: msg`fish`,
  peanuts: msg`peanuts`,
  soya: msg`soya`,
  milk: msg`milk`,
  nuts: msg`nuts`,
  celery: msg`celery`,
  mustard: msg`mustard`,
  sesame: msg`sesame`,
  sulphites: msg`sulphites`,
  lupin: msg`lupin`,
  molluscs: msg`molluscs`,
}

export type Allergen = keyof typeof allergens
export const allergenKeys = Object.keys(allergens) as Allergen[]

export interface Dish {
  name: MessageDescriptor
  text: MessageDescriptor
  /** In whole euros. */
  price: number
  contains: Allergen[]
}

/** These have a scene of their own on the home page. */
export const clams: Dish = {
  name: msg`Clams with garlic and herbs`,
  text: msg`Olive oil, white wine and lemon. The bread is for the sauce.`,
  price: 18,
  contains: ['gluten', 'sulphites', 'molluscs'],
}
export const prawns: Dish = {
  name: msg`Prawns off the grill`,
  text: msg`Garlic butter, lemon, and a plate that is still hot.`,
  price: 21,
  contains: ['crustaceans', 'milk'],
}
export const pot: Dish = {
  name: msg`The pot of the day`,
  text: msg`Rice or bread stew, depending on the market. It simmers all morning.`,
  price: 16,
  contains: ['gluten', 'crustaceans', 'eggs', 'fish', 'celery', 'molluscs'],
}
export const figs: Dish = {
  name: msg`Figs, almonds and honey`,
  text: msg`From late summer until the tree says otherwise.`,
  price: 7,
  contains: ['nuts'],
}

export const menu: { id: string; name: MessageDescriptor; dishes: Dish[] }[] = [
  {
    id: 'start',
    name: msg`To start`,
    dishes: [
      {
        name: msg`Bread, olive oil and olives`,
        text: msg`Wheat and carob bread, baked in the morning.`,
        price: 4,
        contains: ['gluten'],
      },
      clams,
      {
        name: msg`Octopus salad`,
        text: msg`Red onion, coriander and a good splash of vinegar.`,
        price: 12,
        contains: ['sulphites', 'molluscs'],
      },
      {
        name: msg`Algarve carrots`,
        text: msg`Boiled, then left overnight in garlic, cumin and vinegar.`,
        price: 5,
        contains: ['sulphites'],
      },
    ],
  },
  {
    id: 'grill',
    name: msg`Over charcoal`,
    dishes: [
      {
        name: msg`Whole mackerel`,
        text: msg`Coarse salt, oregano and potatoes crushed in olive oil.`,
        price: 14,
        contains: ['fish'],
      },
      prawns,
      {
        name: msg`Sea bass, opened flat`,
        text: msg`Crisp skin, garlic, and greens from the garden.`,
        price: 23,
        contains: ['fish'],
      },
      {
        name: msg`Piri-piri chicken`,
        text: msg`Half a chicken, tomato and oregano salad. It really is hot.`,
        price: 13,
        contains: [],
      },
    ],
  },
  {
    id: 'pot',
    name: msg`From the clay pot`,
    dishes: [
      pot,
      {
        name: msg`Razor clam rice`,
        text: msg`Loose and soupy, with coriander. Served in the pot.`,
        price: 19,
        contains: ['sulphites', 'molluscs'],
      },
      {
        name: msg`Chickpeas, spinach and egg`,
        text: msg`Cumin, sweet paprika and an egg poached in the broth. No meat.`,
        price: 12,
        contains: ['eggs'],
      },
    ],
  },
  {
    id: 'sweet',
    name: msg`Something sweet`,
    dishes: [
      figs,
      {
        name: msg`Carob and almond tart`,
        text: msg`Dark, moist and made without wheat.`,
        price: 6,
        contains: ['eggs', 'nuts'],
      },
      {
        name: msg`Orange, cinnamon and olive oil`,
        text: msg`Oranges from Silves, sliced and served cold.`,
        price: 5,
        contains: [],
      },
    ],
  },
  {
    id: 'drinks',
    name: msg`To drink`,
    dishes: [
      {
        name: msg`White wine from the Algarve`,
        text: msg`Arinto, dry and fresh. By the glass.`,
        price: 5,
        contains: ['sulphites'],
      },
      {
        name: msg`Red wine from the Algarve`,
        text: msg`Negra Mole, light, served slightly cool. By the glass.`,
        price: 5,
        contains: ['sulphites'],
      },
      {
        name: msg`Draught beer`,
        text: msg`Small, because it warms up quickly.`,
        price: 2,
        contains: ['gluten'],
      },
      {
        name: msg`Lemonade with mint`,
        text: msg`Squeezed when you order it.`,
        price: 4,
        contains: [],
      },
      {
        name: msg`Medronho`,
        text: msg`Strawberry tree brandy from the hills. A small glass is enough.`,
        price: 4,
        contains: [],
      },
    ],
  },
]
