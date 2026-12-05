import React, { useState } from "react";
import Config from "react-native-config";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

const ACCOUNTS_URL = (
  Config.LOADER_ACCOUNTS_URL?.trim() || "https://loader.34-130-148-32.sslip.io/api/accounts/"
).replace(/\/?$/, "/");

type Balance = { id?: string; assetId?: string; symbol: string; amount: string };
type LedgerView = {
  balances: Balance[];
  addresses: Array<{ address: string; balances: Balance[] }>;
};
type MeResponse = {
  user: { displayName: string; accountNumber: string };
  balances: Balance[];
  internalLedger: LedgerView | null;
};

async function request<T>(path: string, token: string, body?: Record<string, unknown>): Promise<T> {
  const response = await fetch(ACCOUNTS_URL + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(body
        ? { "Idempotency-Key": `${Date.now()}-${Math.random().toString(36).slice(2, 18)}` }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Loader request failed");
  return result as T;
}

export function LoaderServerFooter() {
  const [open, setOpen] = useState(false);
  const [accessKey, setAccessKey] = useState("");
  const [token, setToken] = useState("");
  const [me, setMe] = useState<MeResponse | null>(null);
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await operation();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Loader request failed");
    } finally {
      setBusy(false);
    }
  }

  async function login() {
    await run(async () => {
      const result = await request<{ token: string }>("login", "", {
        key: accessKey.trim(),
        client: "native",
      });
      setToken(result.token);
      setAccessKey("");
      setMe(await request<MeResponse>("me", result.token));
      setMessage("Loader account connected");
    });
  }

  async function execute(path: "platform-fund" | "platform-send" | "internal-ledger-send") {
    await run(async () => {
      const body: Record<string, unknown> = { assetId: "tether", amount };
      if (path === "platform-send") body.address = address.trim();
      if (path === "internal-ledger-send") {
        body.sourceAddress = me?.internalLedger?.addresses[0]?.address;
        body.destinationAddress = address.trim();
      }
      const result = await request<{ status: string; reference: string }>(path, token, body);
      setMessage(`${result.status}: ${result.reference}`);
      setMe(await request<MeResponse>("me", token));
    });
  }

  const ledger = me?.internalLedger;

  return (
    <>
      <Pressable
        accessibilityLabel="Open Loader balance"
        onPress={() => setOpen(true)}
        style={styles.toggle}
      >
        <Text style={styles.toggleLabel}>LOADER</Text>
      </Pressable>
      <Modal transparent animationType="slide" visible={open} onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <View style={styles.header}>
              <Text style={styles.title}>Loader balance</Text>
              <Pressable accessibilityLabel="Close Loader balance" onPress={() => setOpen(false)}>
                <Text style={styles.close}>Close</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {!token ? (
                <>
                  <Text style={styles.label}>Access key</Text>
                  <TextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    value={accessKey}
                    onChangeText={setAccessKey}
                    style={styles.input}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !accessKey.trim()}
                    onPress={login}
                    style={[styles.button, busy && styles.disabled]}
                  >
                    <Text style={styles.buttonText}>{busy ? "Connecting..." : "Connect"}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.identity}>
                    {me?.user.displayName} · {me?.user.accountNumber}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => run(async () => setMe(await request<MeResponse>("me", token)))}
                    style={[styles.button, busy && styles.disabled]}
                  >
                    <Text style={styles.buttonText}>Refresh</Text>
                  </Pressable>
                  {me?.balances.map(balance => (
                    <View key={balance.id} style={styles.row}>
                      <Text style={styles.text}>Account {balance.symbol}</Text>
                      <Text style={styles.value}>{balance.amount}</Text>
                    </View>
                  ))}
                  {ledger?.balances.map(balance => (
                    <View key={balance.assetId} style={styles.row}>
                      <Text style={styles.text}>Platform {balance.symbol}</Text>
                      <Text style={styles.value}>{balance.amount}</Text>
                    </View>
                  ))}
                  {ledger?.addresses.map(item => (
                    <View key={item.address} style={styles.row}>
                      <Text style={styles.text}>{item.address}</Text>
                      <Text style={styles.value}>
                        {item.balances.map(value => `${value.amount} ${value.symbol}`).join(", ")}
                      </Text>
                    </View>
                  ))}
                  <Text style={styles.label}>Amount</Text>
                  <TextInput
                    keyboardType="decimal-pad"
                    value={amount}
                    onChangeText={setAmount}
                    style={styles.input}
                  />
                  <Text style={styles.label}>Ledger address</Text>
                  <TextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={address}
                    onChangeText={setAddress}
                    style={styles.input}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => execute("platform-fund")}
                    style={[styles.button, busy && styles.disabled]}
                  >
                    <Text style={styles.buttonText}>Move account → platform</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !address.trim()}
                    onPress={() => execute("platform-send")}
                    style={[styles.button, (busy || !address.trim()) && styles.disabled]}
                  >
                    <Text style={styles.buttonText}>Send platform → Ledger</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !address.trim() || !ledger?.addresses.length}
                    onPress={() => execute("internal-ledger-send")}
                    style={[
                      styles.button,
                      (busy || !address.trim() || !ledger?.addresses.length) && styles.disabled,
                    ]}
                  >
                    <Text style={styles.buttonText}>Send Ledger</Text>
                  </Pressable>
                </>
              )}
              {message ? <Text style={styles.message}>{message}</Text> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  toggle: {
    position: "absolute",
    zIndex: 10000,
    right: 12,
    bottom: 96,
    minWidth: 72,
    minHeight: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#475569",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: "#0f172a",
  },
  toggleLabel: { color: "#fff", fontSize: 9, fontWeight: "700" },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    padding: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  panel: {
    maxHeight: "88%",
    borderRadius: 16,
    padding: 16,
    backgroundColor: "#0f172a",
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  title: { color: "#fff", fontSize: 18, fontWeight: "700" },
  close: { color: "#5eead4", fontSize: 13, fontWeight: "600" },
  identity: { color: "#cbd5e1", marginBottom: 8 },
  label: { color: "#cbd5e1", marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#475569",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: "#fff",
  },
  button: {
    alignItems: "center",
    marginTop: 8,
    borderRadius: 8,
    padding: 10,
    backgroundColor: "#0f766e",
  },
  disabled: { opacity: 0.5 },
  buttonText: { color: "#fff", fontWeight: "700" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#334155",
    paddingVertical: 7,
  },
  text: { flex: 1, color: "#cbd5e1" },
  value: { flexShrink: 1, color: "#fff", fontWeight: "700" },
  message: { color: "#fbbf24", marginTop: 10 },
});
