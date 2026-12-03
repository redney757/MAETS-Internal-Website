import { getAuthenticationPolicy, getAuthenticationProviders } from "../Database/Queries/Authentication.js";

export async function getLoginPolicy() {
  const [policy, providers] = await Promise.all([
    getAuthenticationPolicy(),
    getAuthenticationProviders()
  ]);
  if (!policy) throw new Error("Authentication policy missing");
  const available = new Map(
    providers.filter(p => p.IsEnabled && p.IsConfigured).map(p => [p.ProviderCode, p])
  );
  // Provider priority is automatic. The stored primary identifier is not a user-facing selection.
  const primary = ["ADFS", "AD", "LOCAL"].find(code => available.has(code));
  if (!primary) throw new Error("No enabled, configured authentication provider");
  const failover = Boolean(
    policy.FailoverEnabled && primary === "ADFS" && available.has("AD")
  );
  return { primary, secondary: failover ? "AD" : null, failover, available };
}
