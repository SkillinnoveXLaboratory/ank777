const messages = {
  SUCCESS: 'UPI app reported success. Payment verification pending.',
  FAILURE: 'UPI app reported failure.',
  SUBMITTED: 'Payment pending.',
  RESULT_CANCELED: 'Payment app closed without confirmation. Android cannot tell whether the user tapped Cancel or the app exited without a result.',
};

function reportedStatus(value) {
  if (typeof value !== 'string') return null;
  const status = value.trim().toUpperCase();
  return ['SUCCESS', 'FAILURE', 'SUBMITTED'].includes(status) ? status : null;
}

function queryFields(payload) {
  if (typeof payload !== 'string') return [];
  const query = payload.includes('?') ? payload.slice(payload.indexOf('?') + 1) : payload;
  return query.split('#')[0].split('&').flatMap((parameter) => {
    const separator = parameter.indexOf('=');
    if (separator === -1) return [];
    try {
      const name = decodeURIComponent(parameter.slice(0, separator)).trim().toLowerCase();
      return [[name, decodeURIComponent(parameter.slice(separator + 1))]];
    } catch {
      return [];
    }
  });
}

export function upiActivityReturn(result) {
  // Android's activity result is a report from the payment app.
  if (!result || result.resultCode === 0) return { status: 'RESULT_CANCELED' };
  const extras = Object.entries(result.extra ?? {}).map(([key, value]) => [key.toLowerCase(), value]);
  const fields = [...extras, ...queryFields(result.data)];
  for (const [key, value] of extras) {
    if (key === 'response') fields.push(...queryFields(value));
    if (key === 'tezresponse' && typeof value === 'string') {
      try {
        const response = JSON.parse(value);
        if (response && typeof response === 'object') {
          fields.push(...Object.entries(response).map(([field, detail]) => [field.toLowerCase(), detail]));
        }
      } catch { /* Some apps omit structured response fields. */ }
    }
  }
  const statuses = new Set(fields.filter(([key]) => key === 'status').map(([, value]) => reportedStatus(value)).filter(Boolean));
  if (statuses.size !== 1) return { status: 'RESULT_CANCELED' };
  const reference = ['approvalrefno', 'txnid'].map((name) =>
    fields.find(([key, value]) => key === name && typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{0,79}$/i.test(value.trim()))?.[1].trim(),
  ).find(Boolean);
  return { status: [...statuses][0], ...(reference && { reference }) };
}

export const upiStatusMessage = (status) => messages[status] ?? messages.RESULT_CANCELED;
export const upiActivityMessage = (result) => upiStatusMessage(upiActivityReturn(result).status);
