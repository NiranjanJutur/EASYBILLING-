import React from 'react';
import { KeyboardAvoidingView, Platform, type ViewProps } from 'react-native';

// Android uses adjustResize; iOS needs explicit keyboard avoidance.
export default function KeyboardForm({ children, style, ...props }: ViewProps) {
  return <KeyboardAvoidingView {...props} style={style} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{children}</KeyboardAvoidingView>;
}
