import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Venue } from '../data/types';
import { distanceKm } from '../data/venues';
import { som, venueAvailability, venueFrom } from '../logic/rules';
import { useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, space } from '../theme';
import { AvailBadge, Card, Row, T } from './ui';
import { DiscountTag, KindChip, VenueCover } from './VenueMedia';

export function VenueCard({ venue, compact }: { venue: Venue; compact?: boolean }) {
  const { occ, favorites, toggleFavorite, member } = useApp();
  const nav = useNav();
  const avail = venueAvailability(venue, occ);
  const km = distanceKm(venue.lat, venue.lng);
  const from = venueFrom(venue);
  const fav = favorites.includes(venue.id);

  return (
    <Card onPress={() => nav.push({ name: 'venue', venueId: venue.id })} style={[{ padding: 0 }, compact && { width: 260 }]}>
      <View style={{ padding: 8 }}>
        <VenueCover venue={venue} height={compact ? 110 : 150} />
        <View style={{ position: 'absolute', left: 18, top: 18, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <KindChip kind={venue.kind} dark />
          {/* chegirma tepada: pastki chapda muqovadagi joy nomini yopib qo'yardi */}
          {!!venue.discount && <DiscountTag value={venue.discount} size="sm" />}
        </View>
        <Pressable onPress={() => toggleFavorite(venue.id)} hitSlop={10} style={{ position: 'absolute', top: 18, right: 18, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={fav ? 'heart' : 'heart-outline'} size={18} color={fav ? colors.danger : colors.text} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: space(2), paddingBottom: space(2), paddingTop: 4 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
            {venue.name}
          </T>
          <AvailBadge state={avail.state} />
        </Row>
        <Row gap={10} style={{ marginTop: 4 }}>
          <Row gap={3}>
            <Ionicons name="star" size={13} color="#F2A900" />
            <T v="smallStrong">{venue.rating.toFixed(1)}</T>
            <T v="small">({venue.reviews})</T>
          </Row>
          <Row gap={3}>
            <Ionicons name="navigate-outline" size={13} color={colors.textMuted} />
            <T v="small">{km.toFixed(1)} km</T>
          </Row>
          <T v="small" numberOfLines={1} style={{ flex: 1 }}>
            {venue.metro ? `м. ${venue.metro}` : venue.district}
          </T>
        </Row>
        <Row style={{ marginTop: 10, justifyContent: 'space-between' }}>
          <Row gap={6} style={{ flex: 1 }}>
            <T v="smallStrong" numberOfLines={1} style={{ color: colors.text }}>
              {som(member ? from.price : from.fullPrice)}/{from.unit}
            </T>
            {from.discount > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, height: 22, borderRadius: 999, backgroundColor: colors.primarySoft }}>
                <Ionicons name="diamond" size={11} color={colors.primary} />
                <T style={{ fontSize: 11.5, fontFamily: font.bold, color: colors.primary }} numberOfLines={1}>
                  {member ? `−${from.discount}%` : `${som(from.price)} obuna bilan`}
                </T>
              </View>
            )}
          </Row>
          {!compact && (
            <Row gap={3}>
              <Ionicons name="flash" size={12} color={colors.free} />
              <T v="caption" style={{ color: colors.free }}>Onlayn</T>
            </Row>
          )}
        </Row>
      </View>
    </Card>
  );
}
