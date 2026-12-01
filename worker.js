// Static site Worker: every request is answered straight from the uploaded
// assets. There is no server-side code in HypoDash.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
