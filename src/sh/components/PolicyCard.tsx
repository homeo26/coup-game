/** A policy card: party colour, emblem and name. Selection lifts it and adds a mark. */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { font, latinFont } from '../../theme';
import { Policy } from '../types';
import { sht } from '../i18n';
import { POLICY_LOOK, SH_COLORS } from './palette';

export function PolicyCard({
  policy,
  width,
  selected,
  mark,
  number,
}: {
  policy: Policy;
  width: number;
  selected?: boolean;
  /** What the selection will do with the card. */
  mark?: 'discard' | 'enact';
  /** Small position number (policy peek). */
  number?: number;
}) {
  const look = POLICY_LOOK[policy];
  const height = Math.round(width * 1.4);
  return (
    <View
      style={[
        styles.card,
        {
          width,
          height,
          borderColor: selected ? look.light : look.color + '99',
          transform: [{ translateY: selected ? -6 : 0 }],
        },
        selected && { shadowColor: look.color, shadowOpacity: 0.6, shadowRadius: 12 },
      ]}
    >
      <LinearGradient
        colors={[look.deep, '#0c0e12']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.inner, { borderColor: look.color + '55' }]} />
      <Ionicons name={look.icon} size={Math.round(width * 0.4)} color={look.color} />
      <Text
        style={[
          styles.label,
          { color: look.light, fontSize: Math.max(9, Math.round(width * 0.13)) },
        ]}
        numberOfLines={1}
      >
        {sht(look.card)}
      </Text>
      {number !== undefined ? (
        <View style={styles.number}>
          <Text style={styles.numberText}>{number}</Text>
        </View>
      ) : null}
      {selected && mark ? (
        <View
          style={[
            styles.mark,
            { backgroundColor: mark === 'discard' ? SH_COLORS.nein : SH_COLORS.ja },
          ]}
        >
          <Ionicons name={mark === 'discard' ? 'trash' : 'checkmark'} size={13} color="#fff" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 10,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#101216',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  inner: {
    position: 'absolute',
    top: 5,
    left: 5,
    right: 5,
    bottom: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  label: {
    fontFamily: font('black'),
    letterSpacing: 1,
  },
  number: {
    position: 'absolute',
    top: 7,
    left: 7,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: {
    fontSize: 11,
    fontFamily: latinFont('bold'),
    color: '#fff',
  },
  mark: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
