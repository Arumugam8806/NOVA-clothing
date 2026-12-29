import PDFDocument from 'pdfkit';

const fmt = n => `INR ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const addr = a => (a ? [a.line, a.city, a.state, a.country, a.pin].filter(Boolean).join(', ') : '-');

export function streamInvoice(order, res) {
  res.type('application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${order.invoice}.pdf"`);

  const doc = new PDFDocument({ margin: 44, size: 'A4' });
  doc.pipe(res);

  // Header band
  doc.rect(0, 0, doc.page.width, 96).fill('#2c3514');
  doc.fillColor('#ffc20e').fontSize(26).font('Helvetica-Bold').text('NOVA CLOTHINGS', 44, 30);
  doc.fillColor('#f3e8cf').fontSize(9).font('Helvetica').text('TAX INVOICE · OFFICIAL ORDER RECEIPT', 44, 62);
  doc.fillColor('#f3e8cf').fontSize(11).font('Helvetica-Bold').text(order.invoice, 400, 34, { align: 'right', width: 150 });
  doc.fontSize(9).font('Helvetica').text(`Date: ${order.createdAt.slice(0, 10)}`, 400, 52, { align: 'right', width: 150 });
  doc.text(`Order: ${order.id}`, 400, 66, { align: 'right', width: 150 });

  doc.fillColor('#2c3514');
  let y = 120;

  // Seller & Customer blocks
  doc.fontSize(9).font('Helvetica-Bold').text('SELLER', 44, y);
  doc.text('BILLED TO', 300, y);
  y += 14;
  doc.font('Helvetica').fontSize(9.5);
  doc.text('NOVA Clothings Studio Pvt. Ltd.', 44, y);
  doc.text('42 MG Road, Indiranagar', 44, y + 13);
  doc.text('Bengaluru, Karnataka 560038, India', 44, y + 26);
  doc.text('Email: studio@nova.example', 44, y + 39);
  doc.text('GSTIN: 29AABCN1234F1Z5', 44, y + 52);

  doc.text(order.customer.name, 300, y);
  doc.text(order.customer.email, 300, y + 13);
  doc.text(order.customer.mobile, 300, y + 26);
  doc.text(addr(order.customer.billing), 300, y + 39, { width: 250 });

  y += 82;
  doc.font('Helvetica-Bold').fontSize(9).text('SHIPPING ADDRESS', 44, y);
  if (order.customer.gst) doc.text('BUYER GST DETAILS', 300, y);
  y += 13;
  doc.font('Helvetica').fontSize(9.5).text(addr(order.customer.shipping), 44, y, { width: 230 });
  if (order.customer.gst) {
    doc.text(`${order.customer.gst.name} (${order.customer.gst.gstin})`, 300, y, { width: 250 });
    doc.text(`${order.customer.gst.address}, ${order.customer.gst.state}`, 300, y + 14, { width: 250 });
  }

  y += 50;
  // Items Table Header
  doc.rect(44, y, 507, 24).fill('#f3e8cf');
  doc.fillColor('#2c3514').font('Helvetica-Bold').fontSize(8.5);
  doc.text('PRODUCT & VARIANT', 52, y + 8, { width: 190 });
  doc.text('QTY', 250, y + 8, { width: 32, align: 'right' });
  doc.text('MRP', 288, y + 8, { width: 60, align: 'right' });
  doc.text('PRICE', 352, y + 8, { width: 60, align: 'right' });
  doc.text('GST', 416, y + 8, { width: 52, align: 'right' });
  doc.text('TOTAL', 474, y + 8, { width: 68, align: 'right' });
  y += 28;

  doc.font('Helvetica').fontSize(9);
  for (const l of order.lines) {
    const lineTotal = l.price * l.quantity;
    const gstAmt = l.tax ?? Math.round(lineTotal * (l.gst || 0)) / 100;
    doc.fillColor('#2c3514');
    doc.text(l.name, 52, y, { width: 195 });
    doc.fillColor('#566517').fontSize(8).text(`${l.colour} / ${l.size}`, 52, y + 12, { width: 195 });
    doc.fillColor('#2c3514').fontSize(9);
    doc.text(String(l.quantity), 250, y, { width: 32, align: 'right' });
    doc.text(Number(l.mrp).toFixed(2), 288, y, { width: 60, align: 'right' });
    doc.text(Number(l.price).toFixed(2), 352, y, { width: 60, align: 'right' });
    doc.text(`${l.gst || 0}% (${Number(gstAmt).toFixed(0)})`, 416, y, { width: 52, align: 'right' });
    doc.text(Number(lineTotal).toFixed(2), 474, y, { width: 68, align: 'right' });
    y += 30;
    doc.moveTo(44, y - 4).lineTo(551, y - 4).strokeColor('#d8ceb5').lineWidth(0.5).stroke();
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
  }

  y += 14;
  const drawSum = (label, value, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 9.5);
    doc.fillColor(bold ? '#2c3514' : '#4a5230');
    doc.text(label, 350, y, { width: 110, align: 'right' });
    doc.text(value, 464, y, { width: 85, align: 'right' });
    y += bold ? 22 : 16;
  };
  drawSum('Subtotal:', fmt(order.subtotal));
  drawSum('GST / Tax:', fmt(order.tax));
  drawSum('Shipping:', fmt(order.shipping));
  doc.moveTo(360, y).lineTo(551, y).strokeColor('#2c3514').lineWidth(1).stroke();
  y += 8;
  drawSum('Grand Total:', fmt(order.total), true);

  y += 18;
  doc.font('Helvetica').fontSize(8.5).fillColor('#566517');
  doc.text(`Payment Status: ${order.payment.toUpperCase()}  |  Order Status: ${order.status}`, 44, y);
  if (order.tracking) {
    doc.text(`Shipment Tracking: ${order.tracking.id} — ${order.tracking.link}`, 44, y + 14);
  }
  doc.text('This is a computer-generated invoice from NOVA Clothings and does not require a physical signature.', 44, 770, {
    align: 'center',
    width: 507
  });

  doc.end();
}
