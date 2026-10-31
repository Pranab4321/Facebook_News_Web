const ADMIN_PHONE = process.env.ADMIN_NOTIFY_PHONE || '7896072468';
const ADMIN_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || 'mahanandapranab@gmail.com';

function onlyDigits(value = '') {
  return String(value).replace(/\D/g, '');
}

function toIndianE164(phone) {
  const raw = String(phone || '').trim();
  if (!raw) {
    return '';
  }

  if (raw.startsWith('+')) {
    return raw;
  }

  const digits = onlyDigits(raw);
  if (digits.length === 10) {
    return `+91${digits}`;
  }

  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }

  return `+${digits}`;
}

async function sendSms(to, body) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (accountSid && authToken && from) {
    const twilio = require('twilio');
    const client = twilio(accountSid, authToken);

    return client.messages.create({
      from,
      to: toIndianE164(to),
      body
    });
  }

  const webhook = process.env.SMS_WEBHOOK_URL;
  if (webhook) {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: toIndianE164(to),
        body
      })
    });

    if (!response.ok) {
      throw new Error(`SMS webhook failed with status ${response.status}`);
    }

    return { provider: 'webhook' };
  }

  throw new Error('SMS provider is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER or SMS_WEBHOOK_URL.');
}

async function sendEmail(to, subject, text) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass) {
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });

    return transporter.sendMail({
      from: process.env.SMTP_FROM || user,
      to,
      subject,
      text
    });
  }

  const webhook = process.env.EMAIL_WEBHOOK_URL;
  if (webhook) {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, text })
    });

    if (!response.ok) {
      throw new Error(`Email webhook failed with status ${response.status}`);
    }

    return { provider: 'webhook' };
  }

  throw new Error('Email provider is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS or EMAIL_WEBHOOK_URL.');
}

async function notifyOnApplicationSubmitted(reporter) {
  const warnings = [];

  const adminSmsBody = [
    'New reporter application received.',
    `Name: ${reporter.fullName}`,
    `Phone: ${reporter.phone}`,
    `PIN: ${reporter.pin}`
  ].join(' ');

  const adminEmailBody = [
    'A new reporter application was submitted.',
    '',
    `Name: ${reporter.fullName}`,
    `Phone: ${reporter.phone}`,
    `Email: ${reporter.email || 'Not provided'}`,
    `Address: ${reporter.address}`,
    `PIN: ${reporter.pin}`,
    `ID Proof: ${reporter.idproof}`,
    `Message: ${reporter.message || 'Not provided'}`,
    `Submitted At: ${reporter.submittedAt || new Date().toISOString()}`
  ].join('\n');

  try {
    await sendSms(ADMIN_PHONE, adminSmsBody);
  } catch (error) {
    warnings.push(`admin_sms_failed: ${error.message}`);
  }

  try {
    await sendEmail(ADMIN_EMAIL, 'New Reporter Application', adminEmailBody);
  } catch (error) {
    warnings.push(`admin_email_failed: ${error.message}`);
  }

  return warnings;
}

async function notifyApplicantOnApproval(reporter) {
  const warnings = [];

  const applicantSmsBody = [
    `Hello ${reporter.fullName},`,
    'Your reporter application has been approved by FB News Channel.',
    'Our team will contact you shortly.'
  ].join(' ');

  const applicantEmailBody = [
    `Hello ${reporter.fullName},`,
    '',
    'Your reporter application has been approved by FB News Channel.',
    'Our team will contact you shortly.',
    '',
    'Thank you,' ,
    'FB News Channel'
  ].join('\n');

  try {
    await sendSms(reporter.phone, applicantSmsBody);
  } catch (error) {
    warnings.push(`applicant_sms_failed: ${error.message}`);
  }

  if (reporter.email) {
    try {
      await sendEmail(reporter.email, 'Reporter Application Approved', applicantEmailBody);
    } catch (error) {
      warnings.push(`applicant_email_failed: ${error.message}`);
    }
  }

  return warnings;
}

module.exports = {
  notifyOnApplicationSubmitted,
  notifyApplicantOnApproval,
  toIndianE164
};
