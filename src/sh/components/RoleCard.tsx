/** A secret role card, face up (role and party) or face down (tap to reveal). */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { font } from '../../theme';
import { partyOf } from '../engine';
import { SHRole } from '../types';
import { sht } from '../i18n';
import { ROLE_LOOK } from './palette';

export function RoleCard({
  role,
  width,
  faceDown,
}: {
  role: SHRole;
  width: number;
  faceDown?: boolean;
}) {
  const height = Math.round(width * 1.36);
  if (faceDown) {
    return (
      <View style={[styles.card, { width, height, borderColor: 'rgba(233,235,240,0.35)' }]}>
        <LinearGradient
          colors={['#2a2f3a', '#0d0f13']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.inner, { borderColor: 'rgba(233,235,240,0.16)' }]} />
        <Ionicons name="finger-print" size={Math.round(width * 0.36)} color="#a7adba" />
        <Text style={[styles.back, { fontSize: Math.max(11, Math.round(width * 0.075)) }]}>
          {sht('tapReveal')}
        </Text>
      </View>
    );
  }
  const look = ROLE_LOOK[role];
  const party = ROLE_LOOK[partyOf(role)];
  return (
    <View style={[styles.card, { width, height, borderColor: look.color }]}>
      <LinearGradient
        colors={[look.deep, '#0c0e12']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.inner, { borderColor: look.color + '66' }]} />
      <View
        style={[styles.emblem, { borderColor: look.color, width: width / 2, height: width / 2 }]}
      >
        <Ionicons name={look.icon} size={Math.round(width * 0.3)} color={look.light} />
      </View>
      <Text
        style={[styles.name, { color: look.light, fontSize: Math.round(width * 0.13) }]}
        numberOfLines={1}
      >
        {sht(look.name)}
      </Text>
      <Text
        style={[
          styles.party,
          { color: party.color, fontSize: Math.max(11, Math.round(width * 0.065)) },
        ]}
        numberOfLines={1}
      >
        {sht('partyLine', { party: sht(party.name) })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#101216',
    paddingHorizontal: 10,
  },
  inner: {
    position: 'absolute',
    top: 7,
    left: 7,
    right: 7,
    bottom: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  emblem: {
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  name: {
    fontFamily: font('black'),
  },
  party: {
    fontFamily: font('bold'),
    marginTop: -6,
  },
  back: {
    fontFamily: font('bold'),
    color: '#c9ccd4',
    textAlign: 'center',
  },
});
