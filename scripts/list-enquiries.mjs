// Print stored enquiries in the terminal.
//   npm run enquiries            -> latest 20
//   npm run enquiries -- 100     -> latest 100
import { listEnquiries } from '../server/db.js';

const limit = Number(process.argv[2]) || 20;
const { total, items } = listEnquiries({ limit });
console.log(`${total} enquiries stored. Showing the latest ${items.length}:\n`);
for (const e of items) {
  console.log(`${e.reference}  ${e.created_at}  [${e.status}]  via ${e.source}`);
  console.log(`  ${e.name} · ${e.phone}${e.email ? ` · ${e.email}` : ''}`);
  console.log(`  ${e.service} · ${e.location}`);
  console.log(`  ${e.description.replace(/\n/g, '\n  ')}`);
  if (e.budget) console.log(`  Budget: ${e.budget}`);
  if (e.contact_time) console.log(`  Contact time: ${e.contact_time}`);
  if (e.attachment) console.log(`  Attachment: data/uploads/${e.attachment.file} (${e.attachment.originalName})`);
  console.log('');
}
