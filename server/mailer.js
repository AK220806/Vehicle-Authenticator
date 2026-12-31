import nodemailer from 'nodemailer';
import { isSupabaseEnabled, supabase } from './supabaseClient.js';

let transporter = null;

if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendEmailNotification(db, { tripId, to, eventType, subject, body }) {
  let deliveryStatus = 'logged_outbox';

  if (transporter && to) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || 'LogixTrack Fleet <noreply@fleetdemo.com>',
        to,
        subject,
        text: body,
      });
      deliveryStatus = 'sent_smtp';
    } catch (err) {
      console.error('[Email Error]', err.message);
      deliveryStatus = 'smtp_failed_logged';
    }
  } else {
    console.log(`[Email Outbox] To: ${to} | Subject: ${subject}`);
  }

  const record = {
    trip_id: tripId || null,
    recipient_email: to,
    event_type: eventType,
    subject,
    body,
    delivery_status: deliveryStatus,
    sent_at: new Date().toISOString(),
  };

  if (isSupabaseEnabled && supabase) {
    const { data, error } = await supabase
      .from('email_notifications')
      .insert(record)
      .select()
      .single();
    if (error) console.error('[Supabase Email Log Error]', error.message);
    return data || record;
  }

  const localRecord = {
    id: `mail-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...record,
  };
  db.email_notifications.unshift(localRecord);
  return localRecord;
}
