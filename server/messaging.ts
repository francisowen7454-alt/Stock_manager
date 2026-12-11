export interface DeliveryResult {
  deliveryMode: 'live' | 'preview';
  provider: string;
  previewCode?: string;
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim());
}

export function isWhatsAppProviderConfigured(): boolean {
  const hasMeta = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_WHATSAPP_FROM?.trim()
  );
  return hasMeta || hasTwilio;
}

export async function sendEmailVerificationCode(params: {
  to: string;
  code: string;
  purpose: 'register' | 'login';
  storeName?: string;
}): Promise<DeliveryResult> {
  const { to, code, purpose, storeName } = params;
  const appTitle = storeName && storeName.trim() ? storeName.trim() : 'Stock Management';
  const subject =
    purpose === 'register'
      ? `${appTitle} — Email Verification Code (${code})`
      : `${appTitle} — Sign-In Verification Code (${code})`;

  const textBody =
    purpose === 'register'
      ? `Your verification code for registering your ${appTitle} account is: ${code}. This code expires in 10 minutes.`
      : `Your sign-in verification code for ${appTitle} is: ${code}. This code expires in 10 minutes. If you did not request this, ignore this message.`;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from = process.env.MAIL_FROM?.trim() || 'Stock Management <onboarding@resend.dev>';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: textBody,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Unknown email provider error');
      console.error('[Messaging] Resend email error:', response.status, errText);
      throw new Error('Failed to send verification email. Please check email provider settings and try again.');
    }

    return { deliveryMode: 'live', provider: 'resend' };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Email verification service is not configured yet. Configure RESEND_API_KEY in server environment secrets.'
    );
  }

  console.log(`[Messaging][Preview Email] To: ${to} | Purpose: ${purpose} | Code: ${code}`);
  return {
    deliveryMode: 'preview',
    provider: 'preview',
    previewCode: code,
  };
}

export async function sendWhatsAppVerificationCode(params: {
  to: string;
  code: string;
  storeName?: string;
}): Promise<DeliveryResult> {
  const { to, code, storeName } = params;
  const appTitle = storeName && storeName.trim() ? storeName.trim() : 'Stock Management';
  const messageText = `${appTitle} Security Code: ${code}. Valid for 10 minutes. Do not share this code with anyone.`;

  // Option 1: Meta WhatsApp Cloud API
  const metaToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (metaToken && metaPhoneId) {
    const digitsOnly = to.replace(/\D/g, '');
    const response = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(metaPhoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${metaToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: digitsOnly,
        type: 'text',
        text: { body: messageText },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Unknown WhatsApp Cloud API error');
      console.error('[Messaging] WhatsApp Cloud API error:', response.status, errText);
      throw new Error('Failed to send WhatsApp verification code. Please check your WhatsApp API configuration.');
    }

    return { deliveryMode: 'live', provider: 'whatsapp_cloud' };
  }

  // Option 2: Twilio WhatsApp API
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (twilioSid && twilioToken && twilioFrom) {
    const form = new URLSearchParams();
    form.set('From', twilioFrom.startsWith('whatsapp:') ? twilioFrom : `whatsapp:${twilioFrom}`);
    form.set('To', to.startsWith('whatsapp:') ? to : `whatsapp:${to}`);
    form.set('Body', messageText);

    const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Unknown Twilio error');
      console.error('[Messaging] Twilio WhatsApp error:', response.status, errText);
      throw new Error('Failed to send WhatsApp verification code via Twilio.');
    }

    return { deliveryMode: 'live', provider: 'twilio_whatsapp' };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'WhatsApp verification service is not configured yet. Configure WhatsApp Cloud API or Twilio credentials in server environment secrets.'
    );
  }

  console.log(`[Messaging][Preview WhatsApp] To: ${to} | Code: ${code}`);
  return {
    deliveryMode: 'preview',
    provider: 'preview',
    previewCode: code,
  };
}
