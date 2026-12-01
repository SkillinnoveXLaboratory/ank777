// Holds in-progress auth data (phone, purpose, pending registration) between screens,
// so passwords never travel in route params / URLs.
let state = {};
export const flow = {
  set(v) { state = { ...state, ...v }; },
  get() { return state; },
  clear() { state = {}; },
};
