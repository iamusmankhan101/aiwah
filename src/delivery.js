// Delivery charges in PKR by area, shared by the site and the server.
// Bands are road km from Askari 11: 0-10 = 200, 10-20 = 300, 20-30 = 350, over 30 = 400. Move an area between lists to change its charge.
// fee null = agreed with the customer before sending.
export const OTHER = 'Another part of Lahore'
export const OUTSIDE = 'Outside Lahore'

export const zones = [
  { fee: 0, areas: ['Askari 11'] },
  { fee: 200, areas: ['DHA Phase 1', 'DHA Phase 2', 'DHA Phase 4', 'DHA Phase 5', 'DHA Phase 6', 'DHA Phase 8', 'DHA Phase 9 Town', 'Eden Avenue'] },
  { fee: 300, areas: ['Airport', 'Askari 1', 'Askari 10', 'Barki', 'Cavalry Ground', 'DHA Phase 3', 'DHA Phase 7', 'Dharampura', 'Garden Town', 'Garhi Shahu', 'Green Town', 'Gulberg', 'Harbanspura', 'Kahna', 'Model Town', 'Mughalpura', 'Paragon City', 'Saddar', 'Shadman', 'Township'] },
  { fee: 350, areas: ['Allama Iqbal Town', 'Anarkali', 'Awan Town', 'Baghbanpura', 'Bahria Nasheman', 'Batapur', 'Faisal Town', 'Gulshan-e-Ravi', 'Ichhra', 'Islampura', 'Johar Town', 'Lake City', 'Manawan', 'Mozang', 'Muslim Town', 'PIA Housing Society', 'Sabzazar', 'Samanabad', 'Shahdara', 'Thokar Niaz Baig', 'Valencia', 'Walled City', 'Wapda Town'] },
  { fee: 400, areas: ['Bahria Orchard', 'Bahria Town', 'DHA EME', 'Izmir Town', 'Raiwind', 'Wagah'] },
  { fee: null, areas: [OTHER, OUTSIDE] },
]

const fees = new Map(zones.flatMap((z) => z.areas.map((a) => [a, z.fee])))
export const isArea = (area) => fees.has(area)
/** Charge for an area: a number, or null when it has to be agreed. */
export const deliveryFee = (area) => fees.get(area) ?? null
