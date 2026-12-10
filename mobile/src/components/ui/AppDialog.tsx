import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemedStyles } from '../../context/ThemeContext';
import { ThemeColors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { ThemeShadows } from '../../theme/shadows';
import { typography } from '../../theme/typography';

export type DialogButtonStyle = 'default' | 'cancel' | 'destructive';

export interface DialogButton {
  text: string;
  onPress?: () => void | Promise<void>;
  style?: DialogButtonStyle;
}

interface DialogState {
  visible: boolean;
  title: string;
  message?: string;
  buttons: DialogButton[];
}

interface DialogContextValue {
  alert: (title: string, message?: string, buttons?: DialogButton[]) => void;
  confirm: (title: string, message?: string, buttons?: DialogButton[]) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

let globalAlert: DialogContextValue['alert'] | null = null;

export function appAlert(title: string, message?: string, buttons?: DialogButton[]) {
  // Preserve native behavior on iOS/Android.
  if (Platform.OS !== 'web') {
    const nativeButtons = (buttons || []).map((b) => ({
      text: b.text,
      onPress: b.onPress,
      style: b.style }));
    appAlert(title, message, nativeButtons.length > 0 ? nativeButtons : undefined);
    return;
  }

  if (globalAlert) {
    globalAlert(title, message, buttons);
    return;
  }

  // Web fallback (should not happen once provider mounted)
  const text = message ? `${title}\n\n${message}` : title;
  if (!buttons || buttons.length <= 1) {
    // eslint-disable-next-line no-alert
    window.alert(text);
    buttons?.[0]?.onPress?.();
  } else {
    // eslint-disable-next-line no-alert
    const ok = window.confirm(text);
    const confirmBtn = buttons.find((b) => b.style !== 'cancel') || buttons[buttons.length - 1];
    const cancelBtn = buttons.find((b) => b.style === 'cancel');
    (ok ? confirmBtn?.onPress : cancelBtn?.onPress)?.();
  }
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    return {
      alert: (title, message, buttons) => appAlert(title, message, buttons),
      confirm: async () => false };
  }
  return ctx;
}

export function AppDialogProvider({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const [state, setState] = useState<DialogState>({ visible: false, title: '', message: '', buttons: [] });
  const queueRef = useRef<DialogState[]>([]);

  const closeAndRun = useCallback((btn?: DialogButton) => {
    setState((prev) => ({ ...prev, visible: false }));
    setTimeout(() => {
      void btn?.onPress?.();
      // show next queued dialog
      setState((prev) => {
        if (prev.visible) return prev;
        const next = queueRef.current.shift();
        return next ?? { visible: false, title: '', message: '', buttons: [] };
      });
    }, 0);
  }, []);

  const alert = useCallback((title: string, message?: string, buttons?: DialogButton[]) => {
    const normalizedButtons = (buttons && buttons.length > 0) ? buttons : [{ text: 'OK', style: 'default' as const }];
    const next: DialogState = { visible: true, title, message, buttons: normalizedButtons };
    setState((prev) => {
      if (!prev.visible) return next;
      queueRef.current.push(next);
      return prev;
    });
  }, []);

  const confirm = useCallback((title: string, message?: string, buttons?: DialogButton[]) => {
    return new Promise<boolean>((resolve) => {
      const wrapped = (buttons && buttons.length > 0 ? buttons : [
        { text: 'Cancel', style: 'cancel' as const },
        { text: 'OK', style: 'default' as const },
      ]).map((b) => ({
        ...b,
        onPress: async () => {
          resolve(b.style !== 'cancel');
          await b.onPress?.();
        } }));
      alert(title, message, wrapped);
    });
  }, [alert]);

  // install global bridge for imperative usage in non-hook modules
  globalAlert = alert;

  const value = useMemo(() => ({ alert, confirm }), [alert, confirm]);

  return (
    <DialogContext.Provider value={value}>
      {children}
      <Modal transparent visible={state.visible} animationType="fade" onRequestClose={() => closeAndRun(state.buttons.find(b => b.style === 'cancel') || state.buttons[0])}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => closeAndRun(state.buttons.find(b => b.style === 'cancel') || state.buttons[0])} />
          <View style={styles.card} accessibilityRole="alert">
            <Text style={styles.title}>{state.title}</Text>
            {state.message ? <Text style={styles.message}>{state.message}</Text> : null}
            <View style={[styles.actions, state.buttons.length > 2 && styles.actionsColumn]}>
              {state.buttons.map((btn, idx) => {
                const isCancel = btn.style === 'cancel';
                const isDestructive = btn.style === 'destructive';
                return (
                  <Pressable
                    key={`${btn.text}-${idx}`}
                    accessibilityRole="button"
                    onPress={() => closeAndRun(btn)}
                    style={({ pressed }) => [
                      styles.button,
                      state.buttons.length > 2 && styles.buttonFull,
                      isCancel && styles.buttonCancel,
                      isDestructive && styles.buttonDestructive,
                      !isCancel && !isDestructive && styles.buttonDefault,
                      pressed && styles.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.buttonText, isCancel && styles.buttonTextCancel, isDestructive && styles.buttonTextDestructive, !isCancel && !isDestructive && styles.buttonTextDefault]}>{btn.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
    backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
    card: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, ...shadows.card },
    title: { ...typography.h3, color: colors.textPrimary, marginBottom: spacing.xs },
    message: { ...typography.body, color: colors.textMuted, marginBottom: spacing.md },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.sm, flexWrap: 'wrap' },
    actionsColumn: { flexDirection: 'column-reverse', alignItems: 'stretch' },
    button: { minWidth: 96, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1, alignItems: 'center' },
    buttonFull: { width: '100%' },
    buttonDefault: { backgroundColor: colors.primarySolid, borderColor: colors.primarySolid },
    buttonCancel: { backgroundColor: colors.surface, borderColor: colors.border },
    buttonDestructive: { backgroundColor: colors.error, borderColor: colors.error },
    buttonPressed: { opacity: 0.85 },
    buttonText: { ...typography.caption, fontWeight: '700' },
    buttonTextDefault: { color: colors.onPrimarySolid },
    buttonTextCancel: { color: colors.textPrimary },
    buttonTextDestructive: { color: colors.onPrimarySolid } });
