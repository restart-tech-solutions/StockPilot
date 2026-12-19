import PlatformSettings from "../models/PlatformSettings";

const MAINTENANCE_CACHE_TTL_MS = 20 * 1000;

let cachedMaintenanceMode: boolean | undefined;
let cachedAt = 0;

/**
 * Returns the platform maintenance flag, cached in memory for a short TTL so
 * the global availability check does not hit MongoDB on every request.
 * If the lookup fails and a previously cached value exists, that value is
 * returned instead of failing the request.
 */
export async function getMaintenanceMode(): Promise<boolean> {
  const now = Date.now();
  if (
    cachedMaintenanceMode !== undefined &&
    now - cachedAt < MAINTENANCE_CACHE_TTL_MS
  ) {
    return cachedMaintenanceMode;
  }

  try {
    const settings = await PlatformSettings.findOne({ key: "platform" })
      .select("maintenanceMode")
      .lean();
    cachedMaintenanceMode = Boolean(settings?.maintenanceMode);
    cachedAt = Date.now();
    return cachedMaintenanceMode;
  } catch (error) {
    if (cachedMaintenanceMode !== undefined) {
      console.error(
        "Platform settings lookup failed; using cached maintenance flag:",
        error
      );
      return cachedMaintenanceMode;
    }
    throw error;
  }
}

/** Clears the cached flag so the next request reads fresh settings. */
export function invalidatePlatformSettingsCache(): void {
  cachedMaintenanceMode = undefined;
  cachedAt = 0;
}
