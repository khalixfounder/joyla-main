import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { AddCardSheet } from '../components/AddCardSheet';
import { GlyphTile, Input, ListItem, PayOtpSheet, Progress, SectionTitle } from '../components/more';
import { Badge, Button, Card, Chip, Divider, Empty, Header, IconName, Rise, Row, Screen, T } from '../components/ui';
import { Venue } from '../data/types';
import { venues } from '../data/venues';
import { daysLeft, durationBy, durations, isActive, isFrozen, MIN_FREEZE_DAYS, PLAN, priceFor, promoDiscount, REFUND_WINDOW_DAYS, SCORE } from '../logic/abonement';
import { DAY, nowMs } from '../logic/clock';
import { cancelTable, dateLabel, som, venueFrom } from '../logic/rules';
import { Tx, useApp } from '../store/AppStore';
import { useNav } from '../store/Nav';
import { colors, font, radius, space } from '../theme';

/** Chegirmasi eng katta faol joylar */
const topDiscounts = (n: number) =>
  venues
    .filter((v) => (v.discount ?? 0) > 0 && v.rooms.some((r) => r.active !== false))
    .sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0))
    .slice(0, n);

function DiscountRow({ v, onPress }: { v: Venue; onPress: () => void }) {
  const f = venueFrom(v);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={s.discRow}>
      <View style={[s.discPct]}>
        <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 15 }}>−{v.discount}%</T>
      </View>
      <View style={{ flex: 1 }}>
        <T v="bodyStrong" numberOfLines={1}>{v.name}</T>
        <T v="caption" numberOfLines={1}>{v.district}</T>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T v="smallStrong" style={{ color: colors.primary }}>{som(f.price)}</T>
        <T v="caption" style={{ textDecorationLine: 'line-through' }}>{som(f.fullPrice)}</T>
      </View>
    </Pressable>
  );
}

// ================================================================ Obuna tab
export function AbonementScreen() {
  const app = useApp();
  const { abonement: a, bookings, score, level } = app;
  const nav = useNav();

  if (!a || !isActive(a)) return <PlansIntro expired={!!a} />;

  const d = durationBy(a.months);
  const frozen = isFrozen(a);
  const totalDays = Math.max(1, Math.round((+new Date(a.end) - +new Date(a.start)) / DAY));
  const left = daysLeft(a.end);
  const canRefund = nowMs() - +new Date(a.start) < REFUND_WINDOW_DAYS * DAY;
  const counted = bookings.filter((b) => b.member && !['cancelled', 'rejected', 'expired', 'hold'].includes(b.status));
  const saved = counted.reduce((sum, b) => sum + Math.max(0, (b.fullAmount ?? b.amount) - b.amount), 0);

  const share = () => Share.share({ message: `JoySpace — coworking, kutubxona, choyxona va sport joylariga 50% gacha chegirma. Promo kodim ${app.user?.promoCode}: obunaga 10% chegirma.` });

  return (
    <Screen>
      <T v="h1">Obuna</T>

      <Rise>
        <View style={s.card}>
          <LinearGradient colors={[colors.primaryDark, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={8}>
              <Ionicons name="diamond" size={20} color={colors.accent} />
              <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 22 }}>{PLAN.name}</T>
            </Row>
            {frozen ? <Badge label="Muzlatilgan" icon="snow-outline" color={colors.primaryDark} bg="#CFE3F2" /> : <Badge label="Faol" icon="checkmark" color={colors.primaryDark} bg={colors.accent} />}
          </Row>
          <T style={{ color: 'rgba(255,255,255,0.75)', fontFamily: font.regular, marginTop: 2 }}>
            {d.label} · {dateLabel(new Date(a.end))} gacha
          </T>
          <Row style={{ marginTop: space(2), justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <T style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, fontFamily: font.medium }}>Tejaganingiz</T>
              <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 30, lineHeight: 36 }}>{som(saved)}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, fontFamily: font.medium }}>Qolgan kun</T>
              <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 28 }}>{left}</T>
            </View>
          </Row>
          <View style={{ marginTop: 10 }}>
            <Progress value={left / totalDays} color={colors.accent} height={6} track="rgba(255,255,255,0.18)" />
          </View>
          <T style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 8, fontFamily: font.regular }}>
            {frozen ? `Muzlatilgan: ${dateLabel(new Date(a.frozenUntil!))} gacha. Chegirma vaqtincha ishlamaydi.` : `Hamkor joylarda 10–50% chegirma · ${counted.length} ta chegirmali bron`}
          </T>
        </View>
      </Rise>

      <View style={s.actions}>
        <Action icon="snow-outline" label={frozen ? 'Faollashtirish' : 'Muzlatish'} sub={`${a.freezeDaysLeft} kun`} onPress={() => nav.push({ name: 'freeze' })} disabled={!frozen && a.freezeDaysLeft < MIN_FREEZE_DAYS} />
        <Action icon="pricetags-outline" label="Chegirmalar" sub="Joylar" onPress={() => nav.goTab('search', {})} />
        <Action icon="share-social-outline" label="Promo" sub={app.user?.promoCode ?? ''} onPress={share} />
      </View>

      <SectionTitle title="Eng katta chegirmalar" action="Hammasi" onAction={() => nav.goTab('search', {})} />
      <Card style={{ padding: 0 }}>
        {topDiscounts(5).map((v, i) => (
          <View key={v.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
            <DiscountRow v={v} onPress={() => nav.push({ name: 'venue', venueId: v.id })} />
          </View>
        ))}
      </Card>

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
        <T v="small" style={{ color: colors.text }}>Bir vaqtda {level.maxActive} tagacha faol bron.</T>
        <T v="caption" style={{ marginTop: 8 }}>
          Tashrif +{SCORE.visit} · bekor qilish {SCORE.cancel} · kech bekor qilish {SCORE.lateCancel} · kelmaslik {SCORE.noShow}
        </T>
      </Card>

      <Card style={{ marginTop: space(2), padding: 0 }}>
        <ListItem icon="receipt-outline" label="To'lovlar tarixi" onPress={() => nav.push({ name: 'payments' })} />
        <ListItem icon="information-circle-outline" label="Obuna qanday ishlaydi" onPress={() => nav.push({ name: 'how' })} />
      </Card>
      <T v="caption" style={{ marginTop: 8 }}>Obuna bir marta to'lanadi va kartadan avtomatik yechilmaydi. Muddat tugashidan 3 kun oldin eslatamiz.</T>

      {canRefund && (
        <Button
          title={`Obunani qaytarish (${REFUND_WINDOW_DAYS} kun ichida)`}
          kind="ghost"
          style={{ marginTop: space(2) }}
          onPress={() =>
            Alert.alert('Obunani qaytarish', 'Chegirma hali ishlatilmagan bo\'lsa, pul to\'liq qaytariladi (5 ish kuni).', [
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
    </Screen>
  );
}

function Action({ icon, label, sub, onPress, disabled }: { icon: IconName; label: string; sub: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" style={[s.action, disabled && { opacity: 0.45 }]}>
      <GlyphTile icon={icon} size={40} />
      <T v="smallStrong" style={{ marginTop: 6 }}>{label}</T>
      <T v="caption" numberOfLines={1}>{sub}</T>
    </Pressable>
  );
}

function PlansIntro({ expired }: { expired: boolean }) {
  const nav = useNav();
  const best = priceFor(12);
  const maxD = Math.max(0, ...venues.map((v) => v.discount ?? 0));
  return (
    <Screen>
      <T v="h1">Obuna</T>
      {expired && (
        <Card style={{ marginTop: space(2), backgroundColor: colors.fewSoft, shadowOpacity: 0 }}>
          <T v="smallStrong">Obuna muddati tugagan</T>
          <T v="caption">Chegirmalarni davom ettirish uchun obunani yangilang.</T>
        </Card>
      )}
      <Rise>
        <View style={[s.card, { paddingVertical: space(3) }]}>
          <LinearGradient colors={[colors.primaryDark, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Row gap={8}>
            <Ionicons name="diamond" size={20} color={colors.accent} />
            <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 20 }}>{PLAN.name}</T>
          </Row>
          <T style={{ color: colors.white, fontFamily: font.bold, fontSize: 30, lineHeight: 36, marginTop: space(1.5), letterSpacing: -0.5 }}>
            {maxD || 50}% gacha chegirma
          </T>
          <T style={{ color: 'rgba(255,255,255,0.8)', fontFamily: font.regular, marginTop: 4 }}>
            Coworking, ofis, kutubxona, choyxona va sport joylarida — doimiy mijoz narxi.
          </T>
          <Row style={{ marginTop: space(2), justifyContent: 'space-between', alignItems: 'center' }}>
            <T style={{ color: 'rgba(255,255,255,0.85)', fontFamily: font.medium }}>
              oyiga <T style={{ color: colors.white, fontFamily: font.bold }}>{som(best.monthly)}</T> dan
            </T>
            <Button title="Obuna bo'lish" kind="onDark" onPress={() => nav.push({ name: 'buy' })} style={{ paddingHorizontal: space(2.5) }} />
          </Row>
        </View>
      </Rise>

      <SectionTitle title="Obunachilar narxi" action="Hammasi" onAction={() => nav.goTab('search', {})} />
      <Card style={{ padding: 0 }}>
        {topDiscounts(5).map((v, i) => (
          <View key={v.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
            <DiscountRow v={v} onPress={() => nav.push({ name: 'venue', venueId: v.id })} />
          </View>
        ))}
      </Card>

      <SectionTitle title="Obunada nima bor" />
      <Card style={{ gap: 14 }}>
        {(
          [
            ['pricetags-outline', 'Har joyda chegirma', 'Har bir hamkor joyda 10% dan 50% gacha arzon kirish.'],
            ['card-outline', 'Bir marta to\'lov', '1, 3, 6 yoki 12 oyga. Kartadan avtomatik yechilmaydi.'],
            ['snow-outline', 'Muzlatish', '3 oydan boshlab: safarda bo\'lsangiz kunlar yonmaydi.'],
            ['shield-checkmark-outline', '14 kun kafolat', 'Chegirma ishlatmagan bo\'lsangiz — pul to\'liq qaytadi.'],
          ] as [IconName, string, string][]
        ).map(([icon, title, text]) => (
          <Row key={title} style={{ alignItems: 'flex-start' }} gap={12}>
            <GlyphTile icon={icon} size={40} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{title}</T>
              <T v="small">{text}</T>
            </View>
          </Row>
        ))}
      </Card>
      <Button title="Obuna bo'lish" onPress={() => nav.push({ name: 'buy' })} style={{ marginTop: space(3) }} />
    </Screen>
  );
}

// ================================================================ Sotib olish

export function BuyScreen(_: { tier?: string }) {
  const { checkoutAbonement, user, abonement, cards, coins } = useApp();
  const [useCoins, setUseCoins] = useState(false);
  const [cardId, setCardId] = useState<string | null>(cards[0]?.mask ?? null); // niqob bo'yicha: server id keyin almashadi
  const [adding, setAdding] = useState(false);
  const [tx, setTx] = useState<Tx | null>(null);
  const nav = useNav();
  const [months, setMonths] = useState<1 | 3 | 6 | 12>(12);
  const [promo, setPromo] = useState('');
  const [provider, setProvider] = useState('Click');
  const [loading, setLoading] = useState(false);
  const pct = promoDiscount(promo, user?.promoCode);
  void _;
  const p = priceFor(months, pct);
  const d = durationBy(months);
  // Coin bilan: narxning 30% gacha (1 coin = 500 so'm), bo'lib to'lashda emas
  const coinUse = useCoins ? Math.min(coins, Math.floor((p.total * 0.3) / 500)) : 0;
  const payTotal = p.total - coinUse * 500;
  const card = cards.find((c) => c.mask === cardId) ?? null;
  // Ulangan karta to'g'ridan-to'g'ri o'z protsessingi orqali (Uzcard/Humo), Visa — Click acquiring orqali
  const payProvider = card ? (card.brand === 'Visa' ? 'Click' : card.brand) : provider;
  const payLabel = card ? `${card.brand} •••• ${card.mask.slice(-4)}` : provider;

  const buy = async () => {
    setLoading(true);
    const r = await checkoutAbonement({ tier: PLAN.id, months, promo, method: 'card', provider: payProvider, coins: coinUse || undefined });
    setLoading(false);
    if (!r.ok) return Alert.alert('Xato', r.error);
    setTx(r.value);
  };
  const paid = () => {
    setTx(null);
    Alert.alert('Obuna faollashdi', `${d.label} davomida hamkor joylarda chegirma ishlaydi.`, [{ text: 'Joy topish', onPress: () => nav.goTab('search', {}) }]);
    nav.goTab('abonement');
  };

  return (
    <Screen
      header={<Header title="JoySpace obuna" />}
      footer={
        <View>
          <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <View>
              <T v="caption">Jami</T>
              <T v="h2" style={{ color: colors.primary }}>
                {som(payTotal)}
              </T>
              {coinUse > 0 && <T v="caption" style={{ color: colors.free }}>−{coinUse} coin ({som(coinUse * 500)})</T>}
            </View>
            {p.saving > 0 && <Badge label={`Tejaysiz ${som(p.saving)}`} color={colors.free} bg={colors.freeSoft} />}
          </Row>
          <Button title={`${payLabel} bilan to'lash`} onPress={buy} loading={loading} disabled={!!abonement && isActive(abonement)} />
        </View>
      }
    >
      <View style={s.buyHero}>
        <GlyphTile icon="diamond-outline" size={44} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong">{PLAN.name}</T>
          <T v="small">Hamkor joylarda 10–50% chegirma. Bir marta to'lov, avtomatik yechilmaydi.</T>
        </View>
      </View>
      <T v="h2" style={{ marginTop: space(3) }}>
        1. Muddat
      </T>
      <View style={s.grid}>
        {durations.map((x) => {
          const q = priceFor(x.months, pct);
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
        <Perk ok icon="pricetags-outline" text={`${d.label} davomida har joyda 10–50% chegirma`} />
        <Perk ok={d.freezeDays > 0} icon="snow-outline" text={d.freezeDays ? `${d.freezeDays} kun muzlatish` : 'Muzlatish yo\'q (3 oydan)'} />
        <Perk ok icon="card-outline" text="Bir marta to'lov — kartadan avtomatik yechilmaydi" />
        <Perk ok icon="return-down-back-outline" text="14 kun ichida to'liq qaytarish (chegirma ishlatilmagan bo'lsa)" />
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

      {coins > 0 && (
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
        2. To'lov
      </T>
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
      <Row style={{ marginTop: 10, flexWrap: 'wrap' }}>
        {['Click', 'Payme'].map((x) => (
          <Chip key={x} label={x} active={!card && provider === x} onPress={() => { setProvider(x); setCardId(null); }} />
        ))}
      </Row>
      <AddCardSheet visible={adding} onClose={() => setAdding(false)} onSaved={(c) => setCardId(c.mask)} />

      <Input label="Promo kod" icon="pricetag-outline" placeholder="Masalan: JOYSPACE10" autoCapitalize="characters" value={promo} onChangeText={setPromo} />
      {promo.length > 0 && (
        <T v="caption" style={{ marginTop: 6, color: pct ? colors.free : colors.danger }}>
          {pct ? `Promo kod qabul qilindi: −${pct}%` : 'Promo kod topilmadi'}
        </T>
      )}
      <T v="caption" style={{ marginTop: space(2) }}>
        To'lov bilan siz ommaviy oferta va kirish qoidalariga rozilik bildirasiz. Obuna muddati tugashidan 3 kun oldin eslatamiz.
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
                Alert.alert(r.ok ? 'Obuna faol' : 'Xato', r.ok ? 'Ishlatilmagan muzlatish kunlari qaytarildi.' : r.error);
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
            Alert.alert('Muzlatildi ❄️', `Obuna ${dateLabel(newEnd)} gacha uzaydi.`);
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
        <Perk ok icon="calendar-outline" text={`Obuna tugashi: ${dateLabel(new Date(a.end))} → ${dateLabel(newEnd)}`} />
        <Perk ok icon="wallet-outline" text="Kirishlar ham shuncha kunga uzayadi, yonmaydi" />
        <Perk ok icon="lock-closed-outline" text="Muzlatish davrida bron qilib bo'lmaydi" />
        <Perk ok icon="flash-outline" text={`Erta faollashtirish mumkin — kamida ${MIN_FREEZE_DAYS} kun hisoblanadi`} />
      </Card>
    </Screen>
  );
}

export function HowScreen() {
  return (
    <Screen header={<Header title="Qanday ishlaydi" />}>
      <Card style={{ gap: 14 }}>
        {(
          [
            ['diamond-outline', 'Obuna', '1, 3, 6 yoki 12 oyga bir marta to\'lanadi. Faol obuna davomida har joyda chegirma ishlaydi.'],
            ['pricetags-outline', 'Narx', 'Har joyning o\'z kirish narxi bor. Obunachilar 10–50% arzon to\'laydi, chegirma joy kartasida ko\'rsatiladi.'],
            ['search-outline', 'Joy va vaqt', 'Bo\'sh joy real vaqtda ko\'rsatiladi. Bron 90 kungacha oldin.'],
            ['qr-code-outline', 'Kirish', '"Keldim" → yuz tasdig\'i → QR kod. Kechikish 15 daqiqagacha.'],
          ] as [IconName, string, string][]
        ).map(([icon, title, text], i) => (
          <Row key={title} style={{ alignItems: 'flex-start' }} gap={12}>
            <GlyphTile icon={icon} size={40} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{i + 1}. {title}</T>
              <T v="small">{text}</T>
            </View>
          </Row>
        ))}
      </Card>

      <SectionTitle title="Bekor qilish" />
      <Card>
        {cancelTable.map((c, i) => (
          <Row key={c.label} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <T v="small" style={{ flex: 1 }}>{c.label} oldin</T>
            <T v="smallStrong">pul {c.moneyPct}% qaytadi</T>
          </Row>
        ))}
      </Card>

      <SectionTitle title="Cheklovlar" />
      <Card style={{ gap: 8 }}>
        <Perk ok icon="today-outline" text="Kuniga 2 tagacha bron, bitta joyda kuniga 1 ta" />
        <Perk ok icon="podium-outline" text="Faol bronlar soni davomat darajasiga bog'liq (1–5)" />
        <Perk ok icon="alert-circle-outline" text="3 marta ketma-ket kelmaslik — 14 kun cheklov" />
        <Perk ok icon="person-outline" text="Obuna shaxsiy, boshqaga o'tkazilmaydi" />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  buyHero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: space(2), borderRadius: radius.card, backgroundColor: colors.primarySoft },
  discRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space(2), paddingVertical: 12 },
  discPct: { minWidth: 54, height: 34, paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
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

