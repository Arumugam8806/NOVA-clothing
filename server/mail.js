import nodemailer from 'nodemailer';
import { change, read } from './store.js';

let transport;

export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && (!process.env.SMTP_USER || process.env.SMTP_PASS));
}

export function isEmailConfigured() {
  return Boolean((process.env.RESEND_API_KEY && process.env.RESEND_FROM) || isSmtpConfigured());
}

function getTransport() {
  if (!isSmtpConfigured()) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {})
    });
  }
  return transport;
}

function buildEmailContent(entry, state) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'studio@nova.example';
  if (entry.type === 'otp') {
    const otp = entry._transientOtp || '******';
    return {
      from,
      to: entry.to,
      // Keep the code out of the subject, where it can be exposed in push previews and logs.
      subject: 'Your NOVA Clothings login verification code',
      text: `Your one-time verification code is ${otp}. It expires in ${entry.otpMinutes || 5} minutes. If you did not request this, please ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:480px;padding:24px;background:#fbf5e6;border:1px solid #d8ceb5;color:#2c3514">
        <h2 style="margin:0 0 8px">NOVA CLOTHINGS</h2>
        <p style="margin:0 0 16px">Use this one-time password to sign in to your customer account:</p>
        <div style="font-size:28px;font-weight:700;letter-spacing:6px;background:#2c3514;color:#ffc20e;padding:14px 20px;display:inline-block">${otp}</div>
        <p style="margin:16px 0 0;font-size:13px">Valid for ${entry.otpMinutes || 5} minutes. Never share this code with anyone.</p>
      </div>`
    };
  }

  const order = state.orders.find(o => o.id === entry.orderId);
  if (!order) return null;
  const recipients = [entry.to, ...(entry.admin && process.env.ADMIN_EMAIL ? [process.env.ADMIN_EMAIL] : [])];
  const products = order.lines.map(l => `${l.name} (${l.colour} / ${l.size}) × ${l.quantity} — ₹${l.price * l.quantity}`).join('\n');
  const tracking = order.tracking ? `\nTracking ID: ${order.tracking.id}\nTracking Link: ${order.tracking.link}` : '';
  const statusLine = `Payment: ${order.payment} | Order Status: ${order.status}`;
  return {
    from,
    to: recipients.join(','),
    subject: `NOVA Clothings · ${entry.event} · ${order.id}`,
    text: `${entry.event}\nOrder ID: ${order.id}\n${statusLine}\n\nItems:\n${products}\n\nSubtotal: ₹${order.subtotal}\nGST: ₹${order.tax}\nShipping: ₹${order.shipping}\nTotal: ₹${order.total}${tracking}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;padding:24px;background:#fbf5e6;border:1px solid #d8ceb5;color:#2c3514">
      <h2 style="margin:0 0 6px">NOVA CLOTHINGS</h2>
      <h3 style="margin:0 0 12px;color:#566517">${entry.event}</h3>
      <p style="margin:0 0 12px"><strong>Order ID:</strong> ${order.id}<br/><strong>Status:</strong> ${order.status} (Payment: ${order.payment})</p>
      <ul style="padding-left:18px;margin:0 0 14px">${order.lines.map(l => `<li>${l.name} (${l.colour} / ${l.size}) × ${l.quantity} — ₹${l.price * l.quantity}</li>`).join('')}</ul>
      <p style="margin:0 0 10px"><strong>Total Payable:</strong> ₹${order.total} (GST: ₹${order.tax}, Shipping: ₹${order.shipping})</p>
      ${order.tracking ? `<p style="margin:12px 0;padding:10px;background:#f3e8cf"><strong>Tracking ID:</strong> ${order.tracking.id}<br/><a href="${order.tracking.link}">Track your shipment</a></p>` : ''}
    </div>`
  };
}

export async function flushMail() {
  const snapshot = read();
  const pending = snapshot.outbox.filter(m => !m.sentAt && m.status !== 'preview' && m.attempts < 8);
  if (!pending.length) return;

  const useResend = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
  const mailer = useResend ? null : getTransport();
  for (const m of pending) {
    if (!mailer && !useResend) {
      await change(s => {
        const row = s.outbox.find(x => x.id === m.id);
        if (!row) return;
        row.status = 'preview';
        row.sentAt = new Date().toISOString();
        delete row._transientOtp;
      });
      continue;
    }

    const msg = buildEmailContent(m, read());
    if (!msg) {
      await change(s => {
        const row = s.outbox.find(x => x.id === m.id);
        if (row) {
          row.status = 'failed';
          row.lastError = 'Associated order not found.';
          row.attempts = 8;
        }
      });
      continue;
    }

    try {
      if (useResend) {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM,
            to: msg.to.split(',').map(address => address.trim()).filter(Boolean),
            subject: msg.subject,
            text: msg.text,
            html: msg.html
          }),
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new Error(`Email API rejected the message (${response.status})${detail ? `: ${detail.slice(0, 180)}` : ''}`);
        }
      } else {
        await mailer.sendMail(msg);
      }
      await change(s => {
        const row = s.outbox.find(x => x.id === m.id);
        if (!row) return;
        row.status = 'sent';
        row.lastError = null;
        row.sentAt = new Date().toISOString();
        row.attempts = (row.attempts || 0) + 1;
        delete row._transientOtp;
      });
    } catch (e) {
      console.error('Email delivery failed for notification', m.id, e.message);
      await change(s => {
        const row = s.outbox.find(x => x.id === m.id);
        if (!row) return;
        row.attempts = (row.attempts || 0) + 1;
        row.status = row.attempts >= 8 ? 'failed' : 'pending';
        row.lastError = e.message;
      });
    }
  }
}
