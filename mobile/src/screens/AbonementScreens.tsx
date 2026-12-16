import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { AddCardSheet } from '../components/AddCardSheet';
import { Input, ListItem, PayOtpSheet, Progress, SectionTitle, Sheet, ToggleRow } from '../components/more';
import { Badge, Button, Card, Chip, Divider, Empty, Header, IconName, Rise, Row, Screen, T } from '../components/ui';
import { TierId } from '../data/types';
import { venues } from '../data/venues';
import {
  daysLeft,
  durationBy,
  durations,
  isActive,
  isFrozen,
  MIN_FREEZE_DAYS,
  nextExpiry,
  priceFor,
  promoDiscount,
  REFUND_WINDOW_DAYS,
  SCORE,
  tierById,
  tiers,
} from '../logic/abonement';
import { DAY, nowMs } from '../logic/clock';
import { ago, cancelTable, dateLabel, som, venueVisitsInPeriod } from '../logic/rules';
import { Tx, useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, radius, space } from '../theme';

// ================================================================ Abonement tab
export function AbonementScreen() {
  const app = useApp();
  const { abonement: a, balance, lots, bookings, score, level } = app;
  const nav = useNav();
  const [upgrade, setUpgrade] = useState(false);
  const [upTx, setUpTx] = useState<Tx | null>(null);

  if (!a || !isActive(a)) return <PlansIntro expired={!!a} />;

  const tier = tierById(a.tier);
  const d = durationBy(a.months);
  const frozen = isFrozen(a);
  const totalDays = Math.round((+new Date(a.end) - +new Date(a.start)) / DAY);
  const left = daysLeft(a.end);
  const exp = nextExpiry(lots);
  const used = venues
    .map((v) => ({ v, n: venueVisitsInPeriod(bookings, v.id, a.periodStart, a.periodEnd) }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n);
  const canRefund = nowMs() - +new Date(a.start) < REFUND_WINDOW_DAYS * DAY;

  const share = () =>
    Share.share({ message: `Joyla — coworking'lar uchun bitta abonement. Mening promo kodim ${app.user?.promoCode}: birinchi abonementga 10% chegirma.` });

  return (
    <Screen>
      <T v="h1">Abonement</T>

      {/* 1Fit uslubidagi karta */}
      <Rise>
      <View style={s.card}>
        <LinearGradient colors={[colors.primaryDark, colors.primaryDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 22 }}>Joyla {tier.name}</T>
          {frozen ? <Badge label="Muzlatilgan" icon="snow-outline" color={colors.primaryDark} bg="#CFE3F2" /> : <Badge label="Faol" icon="checkmark" color={colors.primaryDark} bg={colors.accent} />}
        </Row>
        <T style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.regular, marginTop: 2 }}>
          {d.label} · {dateLabel(new Date(a.end))} gacha
        </T>
        <Row style={{ marginTop: space(2), justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <T style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, fontFamily: font.medium }}>Kirish</T>
            <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 40, lineHeight: 44 }}>{balance}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, fontFamily: font.medium }}>Qolgan kun</T>
            <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 28 }}>{left}</T>
          </View>
        </Row>
        <View style={{ marginTop: 10 }}>
          <Progress value={1 - left / totalDays} color={colors.accent} height={6} />
        </View>
        <T style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 8, fontFamily: font.regular }}>
          {frozen
            ? `Muzlatilgan: ${dateLabel(new Date(a.frozenUntil!))} gacha. Bron qilib bo'lmaydi.`
            : `Keyingi +${tierById(a.nextTier ?? a.tier).credits} kirish: ${dateLabel(new Date(a.periodEnd))}${exp ? ` · ${exp.amount} kirish ${dateLabel(new Date(exp.at))} da yonadi` : ''}`}
        </T>
      </View>
      </Rise>

      {/* Tezkor amallar */}
      <View style={s.actions}>
        <Action icon="snow-outline" label={frozen ? 'Faollashtirish' : 'Muzlatish'} sub={`${a.freezeDaysLeft} kun`} onPress={() => nav.push({ name: 'freeze' })} disabled={!frozen && a.freezeDaysLeft < MIN_FREEZE_DAYS} />
        <Action icon="gift-outline" label="Mehmon" sub={`${a.guestPassesLeft} ta`} onPress={() => nav.push({ name: 'guest' })} disabled={a.guestPassesLeft === 0} />
        <Action icon="trending-up-outline" label="Oshirish" sub={a.tier === 'business' ? 'Maks' : 'Tarif'} onPress={() => setUpgrade(true)} disabled={a.tier === 'business'} />
        <Action icon="share-social-outline" label="Promo" sub={app.user?.promoCode ?? ''} onPress={share} />
      </View>

      {a.installment && (
        <Card style={{ marginTop: space(2) }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="bodyStrong">Bo'lib to'lash · {a.installment.provider}</T>
            <T v="smallStrong" style={{ color: colors.primary }}>
              {a.installment.paidMonths}/{a.installment.months}
            </T>
          </Row>
          <View style={{ marginVertical: 8 }}>
            <Progress value={a.installment.paidMonths / a.installment.months} />
          </View>
          <T v="small">
            Oylik to'lov: {som(a.installment.monthly)} · To'langan: {som(a.paid)} / {som(a.total)}
          </T>
          <T v="caption" style={{ marginTop: 6 }}>Oylik to'lov nasiya xizmati orqali undiriladi.</T>
        </Card>
      )}

      {/* Davomat darajasi (1Fit) */}
      <SectionTitle title="Davomat darajasi" />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row>
            <View style={[s.dot, { backgroundColor: level.color }]} />
            <T v="bodyStrong">{level.label}</T>
          </Row>
          <T v="smallStrong">{score} / 100</T>
        </Row>
        <View style={{ marginVertical: 10 }}>
          <Progress value={score / 100} color={level.color} />
        </View>
        <T v="small" style={{ color: colors.text }}>
          Bir vaqtda {level.maxActive} tagacha faol bron.
        </T>
        <Divider />
        {[
          ['31–100', 'Ideal', '5 ta faol bron'],
          ['6–30', 'Barqaror', '3 ta faol bron'],
          ['0–5', 'Beqaror', '1 ta faol bron'],
        ].map(([r, n, m]) => (
          <Row key={r} style={{ justifyContent: 'space-between', paddingVertical: 2 }}>
            <T v="caption" style={{ width: 60 }}>
              {r}
            </T>
            <T v="caption" style={{ flex: 1, color: colors.text }}>
              {n}
            </T>
            <T v="caption">{m}</T>
          </Row>
        ))}
        <T v="caption" style={{ marginTop: 8 }}>
          Tashrif +{SCORE.visit} · bekor qilish {SCORE.cancel} · kech bekor qilish {SCORE.lateCancel} · kelmaslik {SCORE.noShow}
        </T>
      </Card>

      {/* Tashriflar limiti */}
      <SectionTitle title="Bu davrdagi tashriflar" />
      <Card>
        {used.length === 0 ? (
          <T v="small">Hali tashrif yo'q. Har bir joyga davr ichida limit bor (8–16 tashrif).</T>
        ) : (
          used.map(({ v, n }) => (
            <View key={v.id} style={{ paddingVertical: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="small" style={{ color: colors.text }}>
                  {v.name}
                </T>
                <T v="smallStrong">
                  {n}/{v.monthlyLimit}
                </T>
              </Row>
              <View style={{ marginTop: 4 }}>
                <Progress value={n / v.monthlyLimit} height={5} />
              </View>
            </View>
          ))
        )}
      </Card>

      <Card style={{ marginTop: space(2), padding: 0 }}>
        <ListItem icon="wallet-outline" label="Kirish tarixi va muddatlari" onPress={() => nav.push({ name: 'credits' })} />
        <ListItem icon="receipt-outline" label="To'lovlar tarixi" onPress={() => nav.push({ name: 'payments' })} />
        <ListItem icon="information-circle-outline" label="Kirish nimaga teng" onPress={() => nav.push({ name: 'how' })} />
        <View style={{ paddingHorizontal: space(2) }}>
          <ToggleRow
            label="Avtomatik yangilash"
            sub={a.autoRenew ? `${dateLabel(new Date(a.end))} da ${som(priceFor(a.nextTier ?? a.tier, a.months).total)}` : 'O\'chirilgan'}
            value={a.autoRenew}
            onChange={app.toggleAutoRenew}
          />
        </View>
      </Card>

      {a.nextTier && (
        <T v="caption" style={{ marginTop: 8 }}>
          Keyingi davrdan tarif: {tierById(a.nextTier).name}
        </T>
      )}

      {canRefund && (
        <Button
          title={`Abonementni qaytarish (${REFUND_WINDOW_DAYS} kun ichida)`}
          kind="ghost"
          style={{ marginTop: space(2) }}
          onPress={() =>
            Alert.alert('Abonementni qaytarish', 'Kirish ishlatilmagan bo\'lsa, pul to\'liq qaytariladi (5 ish kuni).', [
              { text: 'Yo\'q', style: 'cancel' },
              {
                text: 'Qaytarish',
                style: 'destructive',
                onPress: async () => {
                  const r = await app.refundAbonement();
                  Alert.alert(r.ok ? 'Qaytarildi' : 'Bo\'lmadi', r.ok ? `${som(r.value)} 5 ish kunida qaytadi.` : r.error);
                },
              },
            ])
          }
        />
      )}

      <Sheet visible={upgrade} onClose={() => setUpgrade(false)} title="Tarifni o'zgartirish">
        {tiers.map((t) => {
          const cur = t.id === a.tier;
          const up = t.credits > tier.credits;
          return (
            <Pressable
              key={t.id}
              disabled={cur}
              onPress={async () => {
                if (up) {
                  const r = await app.checkoutUpgrade(t.id);
                  setUpgrade(false);
                  if (!r.ok) return Alert.alert('Xato', r.error);
                  setUpTx(r.value);
                } else {
                  const r = await app.scheduleDowngrade(t.id);
                  setUpgrade(false);
                  Alert.alert(r.ok ? 'Rejalashtirildi' : 'Xato', r.ok ? `${t.name} keyingi davrdan kuchga kiradi.` : r.error);
                }
              }}
              style={[s.tierRow, cur && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
            >
              <View style={{ flex: 1 }}>
                <T v="bodyStrong">
                  {t.name} · {t.credits} kirish/oy
                </T>
                <T v="caption">{cur ? 'Joriy tarif' : up ? 'Darhol, farq pro-rata' : 'Keyingi davrdan'}</T>
              </View>
              <T v="smallStrong">{som(t.monthPrice)}/oy</T>
            </Pressable>
          );
        })}
      </Sheet>
      <PayOtpSheet tx={upTx} onClose={() => setUpTx(null)} onDone={() => { setUpTx(null); Alert.alert('Tarif oshirildi', 'Qo\'shimcha kirishlar hisobingizda.'); }} />
    </Screen>
  );
}

function Action({ icon, label, sub, onPress, disabled }: { icon: IconName; label: string; sub: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} style={[s.action, disabled && { opacity: 0.45 }]}>
      <View style={s.actionIcon}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <T v="smallStrong" style={{ marginTop: 6 }}>
        {label}
      </T>
      <T v="caption" numberOfLines={1}>
        {sub}
      </T>
    </Pressable>
  );
}

function PlansIntro({ expired }: { expired: boolean }) {
  const nav = useNav();
  return (
    <Screen>
      <T v="h1">Abonement</T>
      {expired && (
        <Card style={{ marginTop: space(2), backgroundColor: colors.fewSoft, shadowOpacity: 0 }}>
          <T v="smallStrong">Abonement muddati tugagan</T>
          <T v="caption">Yangisini oling — qolgan kirishlar muddati bo'yicha amal qiladi.</T>
        </Card>
      )}
      <T v="small" style={{ marginTop: 4 }}>
        Bitta abonement bilan barcha hamkor coworking'larga. Har 30 kunda yangi kirishlar.
      </T>
      <View style={{ gap: space(1.5), marginTop: space(2) }}>
        {tiers.map((t) => {
          const best = priceFor(t.id, 12);
          return (
            <Card key={t.id} onPress={() => nav.push({ name: 'buy', tier: t.id })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row>
                  <T v="h2">{t.name}</T>
                  {t.id === 'pro' && <Badge label="Ommabop" color={colors.primaryDark} bg={colors.accent} />}
                </Row>
                <T v="bodyStrong" style={{ color: colors.primary }}>
                  {t.credits} kirish/oy
                </T>
              </Row>
              <T v="small" style={{ marginTop: 4 }}>
                {t.perks.join(' · ')}
              </T>
              <Divider />
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="small">
                  oyiga <T v="smallStrong">{som(best.monthly)}</T> dan
                </T>
                <T v="smallStrong" style={{ color: colors.primary }}>
                  Tanlash →
                </T>
              </Row>
            </Card>
          );
        })}
      </View>
      <SectionTitle title="Abonementda nima bor" />
      <Card style={{ gap: 12 }}>
        {(
          [
            ['business-outline', 'Barcha hamkor joylar', 'C Space tarmog\'i va boshqa coworking\'lar — bitta ilova, bitta hisob.'],
            ['snow-outline', 'Muzlatish', '3 oydan boshlab: kasal bo\'lsangiz yoki safarda — kunlar yonmaydi.'],
            ['gift-outline', 'Mehmon tashrifi', 'Do\'stingizga bepul 1 kunlik hot desk sovg\'a qiling.'],
            ['card-outline', 'Bo\'lib to\'lash', '3, 6, 12 oylik abonementni oyma-oy to\'lash.'],
            ['return-down-back-outline', '14 kun kafolat', 'Kirish ishlatmagan bo\'lsangiz — pul to\'liq qaytadi.'],
          ] as [IconName, string, string][]
        ).map(([icon, title, text]) => (
          <Row key={title} style={{ alignItems: 'flex-start' }} gap={12}>
            <Ionicons name={icon} size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{title}</T>
              <T v="small">{text}</T>
            </View>
          </Row>
        ))}
      </Card>
      <Button title="Abonement tanlash" onPress={() => nav.push({ name: 'buy' })} style={{ marginTop: space(3) }} />
    </Screen>
  );
}

// ================================================================ Sotib olish
const installmentProviders = ['Alif Nasiya', 'Uzum Nasiya'];

export function BuyScreen({ tier: initialTier }: { tier?: string }) {
  const { checkoutAbonement, user, abonement, cards, coins } = useApp();
  const [useCoins, setUseCoins] = useState(false);
  const [cardId, setCardId] = useState<string | null>(cards[0]?.mask ?? null); // niqob bo'yicha: server id keyin almashadi
  const [adding, setAdding] = useState(false);
  const [tx, setTx] = useState<Tx | null>(null);
  const nav = useNav();
  const [tier, setTier] = useState<TierId>((initialTier as TierId) ?? 'pro');
  const [months, setMonths] = useState<1 | 3 | 6 | 12>(12);
  const [promo, setPromo] = useState('');
  const [method, setMethod] = useState<'card' | 'installment'>('card');
  const [provider, setProvider] = useState('Click');
  const [loading, setLoading] = useState(false);
  const pct = promoDiscount(promo, user?.promoCode);
  const p = priceFor(tier, months, pct);
  const d = durationBy(months);
  const t = tierById(tier);
  const inst = method === 'installment' && d.installment;
  // Coin bilan: narxning 30% gacha (1 coin = 500 so'm), bo'lib to'lashda emas
  const coinUse = useCoins && !inst ? Math.min(coins, Math.floor((p.total * 0.3) / 500)) : 0;
  const payTotal = p.total - coinUse * 500;
  const card = !inst ? cards.find((c) => c.mask === cardId) ?? null : null;
  // Ulangan karta to'g'ridan-to'g'ri o'z protsessingi orqali (Uzcard/Humo), Visa — Click acquiring orqali
  const payProvider = card ? (card.brand === 'Visa' ? 'Click' : card.brand) : provider;
  const payLabel = card ? `${card.brand} •••• ${card.mask.slice(-4)}` : provider;

  const buy = async () => {
    setLoading(true);
    const r = await checkoutAbonement({ tier, months, promo, method: inst ? 'installment' : 'card', provider: payProvider, coins: coinUse || undefined });
    setLoading(false);
    if (!r.ok) return Alert.alert('Xato', r.error);
    setTx(r.value);
  };
  const paid = () => {
    setTx(null);
    Alert.alert('Abonement faollashdi 🎉', `${t.credits} kirish hisobingizda. Har 30 kunda yangilanadi.`, [{ text: 'Joy topish', onPress: () => nav.goTab('search', {}) }]);
    nav.goTab('abonement');
  };

  return (
    <Screen
      header={<Header title="Abonement tanlash" />}
      footer={
        <View>
          <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <View>
              <T v="caption">{inst ? `Bugun (1/${months})` : 'Jami'}</T>
              <T v="h2" style={{ color: colors.primary }}>
                {som(inst ? p.total / months : payTotal)}
              </T>
              {coinUse > 0 && <T v="caption" style={{ color: colors.free }}>−{coinUse} coin ({som(coinUse * 500)})</T>}
            </View>
            {p.saving > 0 && <Badge label={`Tejaysiz ${som(p.saving)}`} color={colors.free} bg={colors.freeSoft} />}
          </Row>
          <Button title={inst ? `${provider} orqali rasmiylashtirish` : `${payLabel} bilan to'lash`} onPress={buy} loading={loading} disabled={!!abonement && isActive(abonement)} />
        </View>
      }
    >
      <T v="h2">1. Tarif</T>
      <View style={{ gap: 10, marginTop: space(1.5) }}>
        {tiers.map((x) => (
          <Pressable key={x.id} onPress={() => setTier(x.id)} style={[s.tierRow, tier === x.id && s.tierActive]}>
            <Ionicons name={tier === x.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={tier === x.id ? colors.white : colors.busy} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <T v="bodyStrong" style={{ color: tier === x.id ? colors.white : colors.text }}>
                {x.name} · {x.credits} kirish/oy
              </T>
              <T v="caption" style={{ color: tier === x.id ? 'rgba(255,255,255,0.8)' : colors.textMuted }}>
                {x.perks[0]}
              </T>
            </View>
          </Pressable>
        ))}
      </View>

      <T v="h2" style={{ marginTop: space(3) }}>
        2. Muddat
      </T>
      <View style={s.grid}>
        {durations.map((x) => {
          const q = priceFor(tier, x.months, pct);
          const active = months === x.months;
          return (
            <Pressable key={x.months} onPress={() => setMonths(x.months)} style={[s.dur, active && s.durActive]}>
              {x.months === 12 && (
                <View style={s.ribbon}>
                  <T style={{ color: colors.white, fontSize: 10, fontFamily: font.bold }}>ENG FOYDALI</T>
                </View>
              )}
              <T v="bodyStrong" style={{ color: active ? colors.white : colors.text }}>
                {x.label}
              </T>
              <T style={{ fontFamily: font.bold, fontSize: 18, color: active ? colors.white : colors.primary, marginTop: 4 }}>{(q.monthly / 1000).toLocaleString('ru-RU')} ming</T>
              <T v="caption" style={{ color: active ? 'rgba(255,255,255,0.8)' : colors.textMuted }}>
                so'm/oy{x.discount ? ` · −${x.discount}%` : ''}
              </T>
            </Pressable>
          );
        })}
      </View>

      <Card style={{ marginTop: space(2), gap: 8 }}>
        <Perk ok icon="wallet-outline" text={`${t.credits * months} kirish jami (${t.credits} har 30 kunda) · ${som(p.perCredit)}/kirish`} />
        <Perk ok={d.freezeDays > 0} icon="snow-outline" text={d.freezeDays ? `${d.freezeDays} kun muzlatish` : 'Muzlatish yo\'q (3 oydan)'} />
        <Perk ok={d.guestPasses > 0} icon="gift-outline" text={d.guestPasses ? `${d.guestPasses} ta mehmon tashrifi` : 'Mehmon tashrifi yo\'q (3 oydan)'} />
        <Perk ok={d.installment} icon="card-outline" text={d.installment ? 'Bo\'lib to\'lash mumkin' : 'Faqat to\'liq to\'lov'} />
        <Perk ok icon="return-down-back-outline" text="14 kun ichida to'liq qaytarish (kirish ishlatilmagan bo'lsa)" />
        {p.full !== p.total && (
          <>
            <Divider />
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="small">Odatiy narx</T>
              <T v="small" style={{ textDecorationLine: 'line-through' }}>
                {som(p.full)}
              </T>
            </Row>
            {p.promoOff > 0 && (
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="small">Promo kod (−{pct}%)</T>
                <T v="smallStrong" style={{ color: colors.free }}>
                  −{som(p.promoOff)}
                </T>
              </Row>
            )}
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="smallStrong">Siz to'laysiz</T>
              <T v="smallStrong">{som(p.total)}</T>
            </Row>
          </>
        )}
      </Card>

      {coins > 0 && !inst && (
        <Card onPress={() => setUseCoins(!useCoins)} style={{ marginTop: space(2), borderColor: useCoins ? colors.primary : colors.border }}>
          <Row gap={12}>
            <Ionicons name="logo-bitcoin" size={24} color="#C98A00" />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">Coin bilan to'lash</T>
              <T v="caption">Balans: {coins} coin · narxning 30% gacha</T>
            </View>
            <Ionicons name={useCoins ? 'checkbox' : 'square-outline'} size={24} color={colors.primary} />
          </Row>
        </Card>
      )}

      <T v="h2" style={{ marginTop: space(3) }}>
        3. To'lov
      </T>
      <Row style={{ marginTop: space(1.5) }}>
        <Chip label="Karta" icon="card-outline" active={method === 'card'} onPress={() => { setMethod('card'); setProvider('Click'); }} />
        <Chip
          label="Bo'lib to'lash"
          icon="calendar-outline"
          active={method === 'installment'}
          onPress={() => {
            if (!d.installment) return Alert.alert('Bo\'lib to\'lash', '3, 6 yoki 12 oylik abonement uchun.');
            setMethod('installment');
            setProvider(installmentProviders[0]);
          }}
        />
      </Row>
      {!inst && (
        <View style={{ gap: 8, marginTop: 10 }}>
          {cards.map((c) => {
            const on = cardId === c.mask;
            return (
              <Pressable key={c.id} onPress={() => setCardId(c.mask)} style={[s.payCard, on && s.payCardOn]}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.primary : colors.busy} />
                <Ionicons name="card" size={20} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{c.brand} {c.mask}</T>
                  <T v="caption">Ulangan karta{c.exp ? ` · ${c.exp}` : ''}</T>
                </View>
              </Pressable>
            );
          })}
          <Pressable onPress={() => setAdding(true)} style={[s.payCard, { borderStyle: 'dashed' }]}>
            <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
            <T v="bodyStrong" style={{ color: colors.primary, flex: 1 }}>{cards.length ? 'Boshqa karta ulash' : 'Karta ulash'}</T>
          </Pressable>
        </View>
      )}
      <Row style={{ marginTop: 10, flexWrap: 'wrap' }}>
        {(inst ? installmentProviders : ['Click', 'Payme']).map((x) => (
          <Chip key={x} label={x} active={!card && provider === x} onPress={() => { setProvider(x); setCardId(null); }} />
        ))}
      </Row>
      <AddCardSheet visible={adding} onClose={() => setAdding(false)} onSaved={(c) => setCardId(c.mask)} />
      {inst && (
        <T v="caption" style={{ marginTop: 8 }}>
          {months} oy × {som(p.total / months)} · ustama yo'q. Abonement darhol faollashadi.
        </T>
      )}

      <Input label="Promo kod" icon="pricetag-outline" placeholder="Masalan: JOYLA10" autoCapitalize="characters" value={promo} onChangeText={setPromo} />
      {promo.length > 0 && (
        <T v="caption" style={{ marginTop: 6, color: pct ? colors.free : colors.danger }}>
          {pct ? `Promo kod qabul qilindi: −${pct}%` : 'Promo kod topilmadi'}
        </T>
      )}
      <T v="caption" style={{ marginTop: space(2) }}>
        To'lov bilan siz ommaviy oferta va kirish qoidalariga rozilik bildirasiz. Obuna avtomatik yangilanadi, 3 kun oldin xabar beramiz.
      </T>
      <PayOtpSheet tx={tx} onClose={() => setTx(null)} onDone={paid} />
    </Screen>
  );
}

function Perk({ ok, icon, text }: { ok: boolean; icon: IconName; text: string }) {
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      <Ionicons name={ok ? icon : 'close-circle-outline'} size={18} color={ok ? colors.primary : colors.busy} />
      <T v="small" style={{ flex: 1, color: ok ? colors.text : colors.textMuted }}>
        {text}
      </T>
    </Row>
  );
}

// ================================================================ Muzlatish
export function FreezeScreen() {
  const { abonement: a, freeze, unfreeze } = useApp();
  const nav = useNav();
  const opts = useMemo(() => [7, 14, 21, 30].filter((n) => a && n <= a.freezeDaysLeft), [a?.freezeDaysLeft]);
  const [days, setDays] = useState(opts[0] ?? MIN_FREEZE_DAYS);
  if (!a) return <Screen header={<Header title="Muzlatish" />}>{null}</Screen>;
  const frozen = isFrozen(a);

  if (frozen)
    return (
      <Screen header={<Header title="Muzlatish" />}>
        <Empty
          icon="snow-outline"
          title={`${dateLabel(new Date(a.frozenUntil!))} gacha muzlatilgan`}
          text={`Hozir faollashtirsangiz, ishlatilmagan kunlar qaytadi (kamida ${MIN_FREEZE_DAYS} kun hisoblanadi).`}
          action={
            <Button
              title="Hozir faollashtirish"
              onPress={async () => {
                const r = await unfreeze();
                Alert.alert(r.ok ? 'Abonement faol' : 'Xato', r.ok ? 'Ishlatilmagan muzlatish kunlari qaytarildi.' : r.error);
                if (r.ok) nav.pop();
              }}
            />
          }
        />
      </Screen>
    );

  const newEnd = new Date(+new Date(a.end) + days * DAY);
  return (
    <Screen
      header={<Header title="Muzlatish" />}
      footer={
        <Button
          title={`${days} kunga muzlatish`}
          disabled={opts.length === 0}
          onPress={async () => {
            const r = await freeze(days);
            if (!r.ok) return Alert.alert('Muzlatib bo\'lmadi', r.error);
            Alert.alert('Muzlatildi ❄️', `Abonement ${dateLabel(newEnd)} gacha uzaydi.`);
            nav.pop();
          }}
        />
      }
    >
      <Card style={{ alignItems: 'center' }}>
        <Ionicons name="snow-outline" size={40} color={colors.primary} />
        <T v="h1" style={{ marginTop: 8 }}>
          {a.freezeDaysLeft} kun
        </T>
        <T v="small">muzlatish uchun qolgan</T>
      </Card>
      <T v="h2" style={{ marginTop: space(3), marginBottom: space(1.5) }}>
        Necha kunga?
      </T>
      {opts.length === 0 ? (
        <T v="small">Muzlatish kunlari yetarli emas (kamida {MIN_FREEZE_DAYS}).</T>
      ) : (
        <Row style={{ flexWrap: 'wrap' }}>
          {opts.map((n) => (
            <Chip key={n} label={`${n} kun`} active={days === n} onPress={() => setDays(n)} />
          ))}
        </Row>
      )}
      <Card style={{ marginTop: space(2), gap: 8 }}>
        <Perk ok icon="calendar-outline" text={`Abonement tugashi: ${dateLabel(new Date(a.end))} → ${dateLabel(newEnd)}`} />
        <Perk ok icon="wallet-outline" text="Kirishlar ham shuncha kunga uzayadi, yonmaydi" />
        <Perk ok icon="lock-closed-outline" text="Muzlatish davrida bron qilib bo'lmaydi" />
        <Perk ok icon="flash-outline" text={`Erta faollashtirish mumkin — kamida ${MIN_FREEZE_DAYS} kun hisoblanadi`} />
      </Card>
    </Screen>
  );
}

// ================================================================ Mehmon tashrifi
export function GuestScreen() {
  const { abonement: a, giftGuest, guestsGifted } = useApp();
  const nav = useNav();
  const [phone, setPhone] = useState('');
  const digits = phone.replace(/\D/g, '');
  return (
    <Screen
      header={<Header title="Mehmon tashrifi" />}
      footer={
        <Button
          title="Sovg'a qilish"
          disabled={digits.length !== 9 || !a || a.guestPassesLeft === 0}
          onPress={async () => {
            const r = await giftGuest(digits);
            if (!r.ok) return Alert.alert('Xato', r.error);
            Alert.alert('Yuborildi 🎁', 'Do\'stingizga SMS havola keldi. 7 kun ichida 1 kunlik hot desk.');
            nav.pop();
          }}
        />
      }
    >
      <Card style={{ alignItems: 'center', backgroundColor: colors.primaryDark }}>
        <Ionicons name="gift" size={40} color={colors.accent} />
        <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 24, marginTop: 8 }}>{a?.guestPassesLeft ?? 0} ta mehmon tashrifi</T>
        <T style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.regular, textAlign: 'center', marginTop: 4 }}>
          Joyla'dan hali foydalanmagan do'stingizga 1 kunlik bepul hot desk. 7 kun amal qiladi.
        </T>
      </Card>
      <Input label="Do'stingiz telefoni" icon="call-outline" keyboardType="phone-pad" value={phone} onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 9))} />
      {guestsGifted.length > 0 && (
        <>
          <SectionTitle title="Yuborilganlar" />
          <Card>
            {guestsGifted.map((g) => (
              <Row key={g.phone} style={{ paddingVertical: 6, justifyContent: 'space-between' }}>
                <T v="small" style={{ color: colors.text }}>
                  +998 {g.phone}
                </T>
                <T v="caption">{ago(g.at)}</T>
              </Row>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

// ================================================================ Kirish balansi (ekran 18)
export function CreditsScreen() {
  const { balance, lots, ledger } = useApp();
  const t = nowMs();
  const live = lots.filter((l) => l.remaining > 0 && +new Date(l.expiresAt) > t).sort((a, b) => +new Date(a.expiresAt) - +new Date(b.expiresAt));
  return (
    <Screen header={<Header title="Kirishlar" />}>
      <Card style={{ alignItems: 'center' }}>
        <T v="caption">Joriy balans</T>
        <T style={{ fontFamily: font.bold, fontSize: 44, color: colors.primary }}>{balance}</T>
        <T v="small">kirish</T>
      </Card>
      <SectionTitle title="Amal qilish muddati" />
      <Card>
        {live.length === 0 ? (
          <T v="small">Faol kirish yo'q</T>
        ) : (
          live.map((l) => (
            <Row key={l.id} style={{ paddingVertical: 6, justifyContent: 'space-between' }}>
              <T v="small" style={{ color: colors.text }}>
                {l.remaining} kirish · {l.source === 'period' ? 'davr' : l.source === 'upgrade' ? 'upgrade' : l.source === 'refund' ? 'qaytarilgan' : 'bonus'}
              </T>
              <T v="smallStrong">{dateLabel(new Date(l.expiresAt))} gacha</T>
            </Row>
          ))
        )}
        <T v="caption" style={{ marginTop: 6 }}>
          Sarf eng tez yonadigan kirishdan boshlanadi. Davr tugagach qoldiq yana 30 kun amal qiladi.
        </T>
      </Card>
      <SectionTitle title="Tarix" />
      <Card style={{ paddingVertical: 4 }}>
        {ledger.length === 0 ? (
          <T v="small" style={{ paddingVertical: 12 }}>
            Hali harakat yo'q
          </T>
        ) : (
          [...ledger].reverse().map((e, i) => (
            <Row key={e.id} style={[s.tr, i === 0 && { borderTopWidth: 0 }]}>
              <Ionicons
                name={e.type === 'grant' ? 'add-circle-outline' : e.type === 'refund' ? 'return-down-back-outline' : e.type === 'expire' ? 'flame-outline' : 'remove-circle-outline'}
                size={18}
                color={e.amount > 0 ? colors.free : e.type === 'expire' ? colors.danger : colors.textMuted}
              />
              <View style={{ flex: 1 }}>
                <T v="small" style={{ color: colors.text }}>
                  {e.note}
                </T>
                <T v="caption">{ago(e.at)}</T>
              </View>
              <T v="smallStrong" style={{ color: e.amount > 0 ? colors.free : colors.text }}>
                {e.amount > 0 ? `+${e.amount}` : e.amount}
              </T>
            </Row>
          ))
        )}
      </Card>
    </Screen>
  );
}

// ================================================================ Qanday ishlaydi
const creditTable: [string, string, string][] = [
  ['Meeting room, 1 soat (≤6 kishi)', '1', '2'],
  ['Meeting room, 1 soat (6+ kishi)', '2', '3'],
  ['Hot desk, 1 kun', '2', '3'],
  ['Ofis xonasi, 1 kun', '4', '5'],
  ['Kunlik pass (kafe, kutubxona)', '1', '1'],
];

export function HowScreen() {
  return (
    <Screen header={<Header title="Qanday ishlaydi" />}>
      <Card style={{ gap: 12 }}>
        {(
          [
            ['card-outline', 'Abonement', 'Tarif (Start/Pro/Business) va muddat (1–12 oy). Har 30 kunda kirishlar yangilanadi.'],
            ['search-outline', 'Joy va vaqt', 'Bo\'sh joy hamkor tasdiqlagan ma\'lumot bo\'yicha ko\'rsatiladi. Bron 2 soat oldin, 90 kungacha.'],
            ['qr-code-outline', 'Kirish', 'Dinamik QR (30 soniyada yangilanadi). Kechikish 15 daqiqagacha.'],
            ['star-outline', 'Baho', 'Har bron so\'ng 3 savol: sifat, tozalik, internet.'],
          ] as [IconName, string, string][]
        ).map(([icon, title, text], i) => (
          <Row key={title} style={{ alignItems: 'flex-start' }} gap={12}>
            <View style={s.actionIcon}>
              <Ionicons name={icon} size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">
                {i + 1}. {title}
              </T>
              <T v="small">{text}</T>
            </View>
          </Row>
        ))}
      </Card>

      <SectionTitle title="Kirish nimaga teng" />
      <Card style={{ padding: 0 }}>
        <Row style={[s.tr, { backgroundColor: colors.primarySoft, borderTopWidth: 0 }]}>
          <T v="caption" style={{ flex: 1, color: colors.text }}>
            Xizmat
          </T>
          <T v="caption" style={s.td}>
            Bo'sh vaqt
          </T>
          <T v="caption" style={s.td}>
            Cho'qqi
          </T>
        </Row>
        {creditTable.map(([a, b, c]) => (
          <Row key={a} style={s.tr}>
            <T v="small" style={{ flex: 1, color: colors.text }}>
              {a}
            </T>
            <T v="smallStrong" style={s.td}>
              {b}
            </T>
            <T v="smallStrong" style={s.td}>
              {c}
            </T>
          </Row>
        ))}
      </Card>
      <T v="caption" style={{ marginTop: 8 }}>
        Cho'qqi vaqti: ish kunlari 10:00–13:00 va 17:00–20:00 (hamkor belgilaydi).
      </T>

      <SectionTitle title="Bekor qilish" />
      <Card>
        {cancelTable.map((c, i) => (
          <Row key={c.label} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <T v="small" style={{ flex: 1 }}>
              {c.label} oldin
            </T>
            <T v="smallStrong">
              kirish {c.creditPct}% · pul {c.moneyPct}%
            </T>
          </Row>
        ))}
      </Card>

      <SectionTitle title="Cheklovlar" />
      <Card style={{ gap: 8 }}>
        <Perk ok icon="today-outline" text="Kuniga 2 tagacha bron, bitta joyda kuniga 1 ta" />
        <Perk ok icon="business-outline" text="Har joyga 30 kunda 8–16 tashrif (joyga qarab)" />
        <Perk ok icon="podium-outline" text="Faol bronlar soni davomat darajasiga bog'liq (1–5)" />
        <Perk ok icon="alert-circle-outline" text="3 marta ketma-ket kelmaslik — 14 kun cheklov" />
        <Perk ok icon="person-outline" text="Abonement shaxsiy, boshqaga o'tkazilmaydi" />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  payCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  payCardOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  card: { marginTop: space(2), backgroundColor: colors.primaryDark, borderRadius: 20, padding: space(2.5), overflow: 'hidden' },
  blob: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: colors.accent, opacity: 0.3 },
  actions: { flexDirection: 'row', gap: 8, marginTop: space(2) },
  action: { flex: 1, backgroundColor: colors.white, borderRadius: radius.card, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  tierRow: { flexDirection: 'row', alignItems: 'center', padding: space(2), borderRadius: radius.card, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, marginBottom: 8 },
  tierActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space(1.5) },
  dur: { width: '48%', flexGrow: 1, padding: space(2), borderRadius: radius.card, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, overflow: 'hidden' },
  durActive: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  ribbon: { position: 'absolute', top: 0, right: 0, backgroundColor: colors.accent, paddingHorizontal: 8, paddingVertical: 3, borderBottomLeftRadius: 8 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(2), paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 10 },
  td: { width: 64, textAlign: 'center', color: colors.text },
});

