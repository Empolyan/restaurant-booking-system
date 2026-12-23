export interface Contact {
  name: string
  email: string
  phone: string
  notes: string
}

/** Fictional: `example.com` and this phone number belong to nobody. */
export const demoContact: Contact = {
  name: 'Ana Exemplo',
  email: 'ana@example.com',
  phone: '+351 900 000 000',
  notes: '',
}

export type ContactField = keyof Contact
export const contactFields: ContactField[] = ['name', 'email', 'phone', 'notes']

/**
 * The fields that the server would refuse. It decides in the end, this only answers
 * sooner. The lengths are limits of the inputs themselves.
 */
export function wrongFields({ name, email, phone }: Contact) {
  const wrong = new Set<ContactField>()
  if (!/\p{L}/u.test(name)) wrong.add('name')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email.trim())) wrong.add('email')
  if (!/^[+(]?\d[\d ().-]{5,28}$/.test(phone.trim())) wrong.add('phone')
  return wrong
}
