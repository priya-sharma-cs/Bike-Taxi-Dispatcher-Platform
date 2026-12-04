const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const url = `${API_BASE_URL}${path}`;
  const config = {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(signal ? { signal } : {}),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let response;
  try {
    response = await fetch(url, config);
  } catch (err) {
    throw new ApiError(
      'Unable to reach backend server. Ensure Spring Boot is running and check VITE_BACKEND_URL / VITE_API_BASE_URL.',
      0,
      err
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  let parsed = null;

  if (text && contentType.includes('application/json')) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  } else if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (!response.ok) {
    const message =
      (parsed && parsed.message) ||
      `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, parsed);
  }

  return parsed;
}

function adminHeaders(adminKey) {
  return {
    'X-Admin-Key': adminKey || '',
  };
}

export const healthApi = {
  check: () => request('/api/health'),
};

export const riderApi = {
  register: (payload) =>
    request('/api/riders/register', { method: 'POST', body: payload }),
  login: (payload) =>
    request('/api/riders/login', { method: 'POST', body: payload }),
  getWallet: (riderId) => request(`/api/riders/${riderId}/wallet`),
  getRides: (riderId) => request(`/api/rides/rider/${riderId}`),
  getStartOtp: (rideId, accessToken) =>
    request(`/api/rides/${rideId}/start-otp`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  logout: (accessToken) =>
    request('/api/riders/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
};

export const locationsApi = {
  search: (query, signal) =>
    request(`/api/locations/search?q=${encodeURIComponent(query)}`, { signal }),
  reverse: (latitude, longitude, signal) =>
    request(`/api/locations/reverse?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`, { signal }),
};

export const fareApi = {
  estimate: (payload) =>
    request('/api/fares/estimate', { method: 'POST', body: payload }),
};

export const rideApi = {
  book: (payload) => request('/api/rides', { method: 'POST', body: payload }),
  getById: (rideId) => request(`/api/rides/${rideId}`),
  cancel: (rideId, actorType, actorId) =>
    request(`/api/rides/${rideId}/cancel`, {
      method: 'POST',
      body: { actorType, actorId },
    }),
};

export const captainApi = {
  register: (payload) =>
    request('/api/captains/register', { method: 'POST', body: payload }),
  login: (payload) =>
    request('/api/captains/login', { method: 'POST', body: payload }),
  getProfile: (captainId) => request(`/api/captains/${captainId}`),
  getOffers: (captainId) => request(`/api/captains/${captainId}/offers`),
  getLocation: (captainId) => request(`/api/captains/${captainId}/location`),
  setAvailability: (captainId, online) =>
    request(`/api/captains/${captainId}/availability`, {
      method: 'PUT',
      body: { online },
    }),
  updateLocation: (captainId, location) =>
    request(`/api/captains/${captainId}/location`, {
      method: 'PUT',
      body: { latitude: Number(location.latitude), longitude: Number(location.longitude), address: location.address },
    }),
  getEarnings: (captainId) => request(`/api/captains/${captainId}/earnings`),
  getRides: (captainId) => request(`/api/rides/captain/${captainId}`),
  acceptOffer: (rideId, captainId) =>
    request(`/api/rides/${rideId}/accept?captainId=${encodeURIComponent(captainId)}`, {
      method: 'PUT',
    }),
  rejectOffer: (rideId, captainId) =>
    request(`/api/rides/${rideId}/reject?captainId=${encodeURIComponent(captainId)}`, {
      method: 'PUT',
    }),
  markArrived: (rideId, captainId) =>
    request(`/api/rides/${rideId}/arrived?captainId=${encodeURIComponent(captainId)}`, {
      method: 'PUT',
    }),
  reissueStartOtp: (rideId, captainId) =>
    request(`/api/rides/${rideId}/start-otp/reissue?captainId=${encodeURIComponent(captainId)}`, {
      method: 'PUT',
    }),
  startRide: (rideId, captainId, otp) =>
    request(`/api/rides/${rideId}/start?captainId=${encodeURIComponent(captainId)}`, {
      method: 'POST',
      body: { otp },
    }),
  completeRide: (rideId, captainId, finalFare) =>
    request(`/api/rides/${rideId}/complete?captainId=${encodeURIComponent(captainId)}`, {
      method: 'POST',
      body: finalFare !== undefined && finalFare !== '' && finalFare !== null
        ? { finalFare: Number(finalFare) }
        : {},
    }),
};

export const adminApi = {
  getDashboard: (adminKey) =>
    request('/api/admin/dashboard', { headers: adminHeaders(adminKey) }),
  getAllRiders: (adminKey) =>
    request('/api/admin/riders', { headers: adminHeaders(adminKey) }),
  getAllCaptains: (adminKey) =>
    request('/api/admin/captains', { headers: adminHeaders(adminKey) }),
  getPendingCaptains: (adminKey) =>
    request('/api/admin/captains/pending', { headers: adminHeaders(adminKey) }),
  approveCaptain: (captainId, adminKey) =>
    request(`/api/admin/captains/${captainId}/approve`, {
      method: 'PUT',
      headers: adminHeaders(adminKey),
    }),
  rejectCaptain: (captainId, adminKey) =>
    request(`/api/admin/captains/${captainId}/reject`, {
      method: 'PUT',
      headers: adminHeaders(adminKey),
    }),
  getAllRides: (adminKey) =>
    request('/api/admin/rides', { headers: adminHeaders(adminKey) }),
};

export const PENDING_BACKEND_APIS = {
  walletTransactions: {
    endpoint: 'GET /api/riders/{id}/wallet/transactions',
    description:
      'Rider ledger transaction history endpoint is not yet exposed by RiderController (only GET /api/riders/{id}/wallet balance exists).',
  },
  adminLogin: {
    endpoint: 'POST /api/admin/login',
    description:
      'Dedicated admin credentials login is not implemented; backend currently authenticates admin routes using the X-Admin-Key header.',
  },
  riderStartOtp: {
    endpoint: 'GET /api/rides/{id}/start-otp',
    description:
      'Requires the short-lived rider bearer session issued by rider registration or login.',
  },
};
