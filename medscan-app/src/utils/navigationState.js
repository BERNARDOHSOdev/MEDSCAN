// Screen params may contain health information. Keep them in navigation memory,
// never serialize them into web URLs, browser history or referrer headers.
// The only exceptions are the public pages whose address *is* the link the
// person shared (a doctor link token or an emergency card id).
const PUBLIC_PARAMS = { SharedRecord: ["token"], EmergencyPublic: ["id"] };

export function publicNavigationState(state) {
  return {
    ...state,
    routes: state.routes.map(({ params, state: nestedState, ...route }) => {
      const kept = (PUBLIC_PARAMS[route.name] || []).filter(key => typeof params?.[key] === "string");
      return {
        ...route,
        ...(kept.length ? { params: Object.fromEntries(kept.map(key => [key, params[key]])) } : {}),
        ...(nestedState ? { state: publicNavigationState(nestedState) } : {})
      };
    })
  };
}
