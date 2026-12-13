// Single source of truth for APS Fabrication business facts used by the API and chatbot.
// Every fact here comes from the company's existing website. Do not add prices,
// specifications, certifications or project claims that the company has not published.

export const COMPANY = {
  name: 'APS Fabrication',
  industry: 'Architectural metal fabrication',
  founded: 2011,
  teamSize: 29,
  city: 'Bangalore',
  address: '#1/1, Jalakanteswara Cross Road, Vinayakanagar, Shanthinagar, Bangalore – 560030',
  phones: ['+91 98452 53244', '+91 63604 00354'],
  email: 'anandhaps@gmail.com',
  whatsapp: '919845253244',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=APS+Fabrication+Jalakanteswara+Cross+Road+Shanthinagar+Bangalore',
  hours: [
    { days: 'Monday – Friday', time: '9:00 AM – 5:30 PM' },
    { days: 'Saturday', time: '9:00 AM – 4:00 PM' },
    { days: 'Sunday', time: 'Closed' },
  ],
  publishedFigures: '300+ satisfied customers and 100+ completed projects (as stated on the company website)',
  about:
    'APS Fabrication was founded in 2011 in Bangalore and has a team of 29 members. Most of its work is unique ' +
    'architectural metal work, because customers often need specific metal structures with special requirements ' +
    'for their business or home. It plans, designs and builds projects ranging from glass railings and designer ' +
    'gates to luxury furniture bases and sculptures.',
};

// Services offered (descriptions from the existing website).
export const SERVICES = [
  {
    id: 'railings',
    en: 'Railings',
    desc: 'Glass, pipe, bend, brass and MS railings for staircases, balconies and terraces.',
  },
  {
    id: 'gates',
    en: 'Gates',
    desc: 'SS and MS gates in wood, laser-cut and brass finishes, made to your design.',
  },
  {
    id: 'roofing',
    en: 'Roofing',
    desc: 'Glass canopies and metal roofing structures built for strength and style.',
  },
  {
    id: 'rolling-shutters',
    en: 'Rolling Shutters',
    desc: 'Secure, smooth-running shutters for shops, warehouses and homes.',
  },
  {
    id: 'window-grills',
    en: 'Window Grills',
    desc: 'Elegant grills that balance safety, ventilation and design.',
  },
  {
    id: 'collapsible-gates',
    en: 'Collapsible Gates',
    desc: 'Space-saving gates with dependable strength and easy operation.',
  },
];

// Other work shown in the company's project gallery.
export const OTHER_WORK =
  'glass staircases, glass canopies, a glass pyramid skylight, glass lifts, main doors (including brass), ' +
  'safety gates, laser cutting and laser-cut panels, post boxes, SS chamber covers, furniture metal bases, ' +
  'sofa legs, centre tables, mirror frames, a swing, a pooja room, metal beading, sculptures, corten steel work ' +
  'and furniture for schools and colleges';

export const SERVICE_NAMES = [...SERVICES.map((s) => s.en), 'Metal Furniture', 'Sculptures & Art', 'Other'];

export const whatsappLink = (text = '') =>
  `https://wa.me/${COMPANY.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
