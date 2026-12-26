import React, { useRef, useState } from 'react';
import { NativeModules, Platform, ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../config/theme';
import { useStore } from '../../context/StoreContext';
import { exportShopBackup, previewShopBackup, restoreShopBackup } from '../../services/local/shopBackup';

function saveWebBackup(name: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openWebBackup(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else if (file.size > 50 * 1024 * 1024) reject(new Error('Backup exceeds the 50 MB import limit'));
      else file.text().then(resolve, reject);
    }, { once: true });
    input.click();
  });
}

export default function ShopBackupScreen() {
  const { activeStore } = useStore();
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [candidate, setCandidate] = useState<{ raw: string; records: number; exportedAt: string } | null>(null);
  const available = Platform.OS === 'web' || Boolean(NativeModules.ShopBackup);

  const run = async (operation: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    setStatus('');
    try { await operation(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not complete the backup operation'); }
    finally {
      active.current = false;
      setBusy(false);
    }
  };

  const save = () => run(async () => {
    const name = `easybilling-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const contents = await exportShopBackup(activeStore.id, activeStore.name);
    if (Platform.OS === 'web') {
      saveWebBackup(name, contents);
      setStatus('Backup download requested. Check your browser downloads.');
    } else if (await NativeModules.ShopBackup.save(name, contents)) {
      setStatus('Backup saved.');
    }
  });

  const open = () => run(async () => {
    setCandidate(null);
    const raw: string | null = Platform.OS === 'web' ? await openWebBackup() : await NativeModules.ShopBackup.open();
    if (raw !== null) setCandidate({ raw, ...previewShopBackup(raw, activeStore.name) });
  });

  const restore = () => run(async () => {
    if (!candidate) return;
    await restoreShopBackup(activeStore.id, activeStore.name, candidate.raw);
    setCandidate(null);
    setStatus('Backup restored. Return to the home screen and refresh your lists.');
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{activeStore.name}</Text>
      <Text style={styles.body}>Save your stock, bills, customers, purchases and supplier payments to a file. Keep it private. It contains customer and shop records.</Text>
      <Text style={styles.body}>To restore, register the same shop name on an empty installation and sign in as owner. Staff PINs and registration settings must be set up separately.</Text>
      {!available && <Text style={styles.error}>File backup is available on Android and web.</Text>}
      {status ? <Text style={styles.body} accessibilityLiveRegion="polite">{status}</Text> : null}
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      <TouchableOpacity accessibilityRole="button" disabled={busy || !available} onPress={save} style={styles.button}>
        <Text style={styles.label}>Save backup file</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" disabled={busy || !available} onPress={open} style={styles.button}>
        <Text style={styles.label}>Choose file to restore</Text>
      </TouchableOpacity>
      {candidate && (
        <>
          <Text style={styles.body}>{candidate.records} records from {new Date(candidate.exportedAt).toLocaleString()}</Text>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={restore} style={styles.button}>
            <Text style={styles.label}>Confirm restore to this store</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => setCandidate(null)} style={styles.button}>
            <Text style={styles.label}>Cancel restore</Text>
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.BACKGROUND },
  content: { padding: SPACING.LG, gap: SPACING.MD },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.TEXT_HEADING },
  body: { fontSize: 16, color: COLORS.TEXT_BODY },
  error: { fontSize: 16, color: COLORS.ERROR },
  button: { backgroundColor: COLORS.PRIMARY, minHeight: 48, padding: SPACING.MD, borderRadius: RADIUS.MD, justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600', color: COLORS.WHITE },
});
