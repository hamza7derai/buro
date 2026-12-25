import { printNodes } from '../../lib/printTickets';

// Prints the school's own page, full A4. The picture must be there before the
// print window opens, or the sheet comes out blank.
export async function printList(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  printNodes(<div className="list-page"><img src={url} alt="" /></div>);
}
