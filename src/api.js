export async function apiRequest(path, options = {}) {
  const { body, headers = {}, ...rest } = options;
  const isFormData = body instanceof FormData;

  const res = await fetch(path, {
    credentials: 'include',
    headers: isFormData
      ? headers
      : { 'Content-Type': 'application/json', ...headers },
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!res.ok) {
    if (res.status === 413) {
      throw new Error('File is too large for upload (max 4 MB).');
    }
    throw new Error(data.error || text?.slice(0, 160) || `Request failed (${res.status})`);
  }
  return data;
}

export function formatSalary(min, max) {
  if (!min && !max) return 'Competitive';
  const fmt = (n) =>
    n >= 100000
      ? `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`
      : `₹${Number(n).toLocaleString()}`;
  if (min && max) return `${fmt(min)} – ${fmt(max)} / yr`;
  return min ? `From ${fmt(min)} / yr` : `Up to ${fmt(max)} / yr`;
}
