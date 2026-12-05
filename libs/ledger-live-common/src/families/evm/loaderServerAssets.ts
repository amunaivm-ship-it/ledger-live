export type LoaderServerAsset = {
  id: string;
  name: string;
  symbol: string;
  decimals: number;
  coingeckoId: string;
  routes: Array<{
    networkId: string;
    contractAddress: string;
  }>;
};

let cachedAssets: LoaderServerAsset[] | undefined;

function isAddress(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
}

function parseConfiguredAssets(raw: string): LoaderServerAsset[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) throw new Error("LOADER_SERVER_ASSETS_JSON must be an array");

  return parsed.map((entry, index) => {
    if (!entry || typeof entry !== "object") throw new Error(`Invalid asset at index ${index}`);
    const value = entry as Record<string, unknown>;
    const routes = Array.isArray(value.routes) ? value.routes : [];
    if (
      typeof value.id !== "string" ||
      !/^[a-z0-9_-]{2,40}$/.test(value.id) ||
      typeof value.name !== "string" ||
      typeof value.symbol !== "string" ||
      typeof value.coingeckoId !== "string" ||
      !Number.isInteger(value.decimals) ||
      Number(value.decimals) < 0 ||
      Number(value.decimals) > 18
    ) {
      throw new Error(`Invalid asset definition at index ${index}`);
    }

    return {
      id: value.id,
      name: value.name,
      symbol: value.symbol.toUpperCase(),
      decimals: Number(value.decimals),
      coingeckoId: value.coingeckoId,
      routes: routes.map((route, routeIndex) => {
        if (!route || typeof route !== "object") {
          throw new Error(`Invalid route ${routeIndex} for ${value.id}`);
        }
        const routeValue = route as Record<string, unknown>;
        if (typeof routeValue.networkId !== "string" || !isAddress(routeValue.contractAddress)) {
          throw new Error(`Invalid route ${routeIndex} for ${value.id}`);
        }
        return {
          networkId: routeValue.networkId,
          contractAddress: routeValue.contractAddress.toLowerCase(),
        };
      }),
    };
  });
}

export function getLoaderServerAssets(): LoaderServerAsset[] {
  if (cachedAssets) return cachedAssets;

  const configured = process.env.LOADER_SERVER_ASSETS_JSON?.trim();
  if (configured) {
    cachedAssets = parseConfiguredAssets(configured);
    return cachedAssets;
  }
  const legacyUsdtContract = process.env.LOADER_SERVER_USDT_CONTRACT_ADDRESS?.trim();
  cachedAssets = isAddress(legacyUsdtContract)
    ? [
        {
          id: "usdt",
          name: "USDT",
          symbol: "USDT",
          decimals: 6,
          coingeckoId: "tether",
          routes: [
            {
              networkId: "loader-server",
              contractAddress: legacyUsdtContract.toLowerCase(),
            },
          ],
        },
      ]
    : [];
  return cachedAssets;
}


