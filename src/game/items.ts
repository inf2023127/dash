import { txt } from './i18n'
// Merchant inventory: weapons and gear the player can buy and equip.
export interface ItemDef {
  id: string
  slot: 'weapon' | 'gear'
  name: string
  price: number
  desc: string
}

export const ITEMS: ItemDef[] = [
  {
    id: 'sword',
    slot: 'weapon',
    name: txt('NEON SWORD'),
    price: 15,
    desc: txt('Melee duel — reach threats about 1.5 tiles away (X to fight).'),
  },
  {
    id: 'bow',
    slot: 'weapon',
    name: txt('DATA BOW'),
    price: 25,
    desc: txt('Call a duel with a threat up to 6 tiles away (X to fight).'),
  },
  {
    id: 'laser',
    slot: 'weapon',
    name: txt('FIREWALL LASER'),
    price: 35,
    desc: txt('Longest reach — and +5s on every challenge timer.'),
  },
  {
    id: 'spell',
    slot: 'weapon',
    name: txt('SHIELD SPELL'),
    price: 45,
    desc: txt('Losing a duel no longer breaks your 2FA stance.'),
  },
  {
    id: 'armor',
    slot: 'gear',
    name: txt('FIREWALL ARMOR'),
    price: 20,
    desc: txt('Shatters to contain the data leak when you answer wrong.'),
  },
  {
    id: 'helmet',
    slot: 'gear',
    name: txt('PRIVACY HELMET'),
    price: 30,
    desc: txt('The Looker cannot read you; +5s on every challenge timer.'),
  },
]

export const itemById = (id: string | null) => (id ? ITEMS.find((i) => i.id === id) ?? null : null)

export const WEAPON_RANGE: Record<string, number> = {
  sword: 48,
  bow: 192,
  laser: 224,
  spell: 256,
}
