import React, { useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../src/lib/api";
import {
  Card,
  EmptyState,
  Field,
  Notice,
  PageTitle,
  PrimaryButton,
  Row,
  Screen,
  SectionTitle,
  ui,
} from "../../src/components/ui";
import { theme } from "../../src/constants/theme";
import type { CalorieDay, MealType, PantryItem, Recipe } from "../../src/types";

const c = theme.colors;
const MEALS: MealType[] = [
  "desayuno",
  "almuerzo",
  "comida",
  "merienda",
  "cena",
  "otro",
];
const MEAL_LABEL: Record<MealType, string> = {
  desayuno: "Desayuno",
  almuerzo: "Almuerzo",
  comida: "Comida",
  merienda: "Merienda",
  cena: "Cena",
  otro: "Otro",
};
const n = (v: string) => Number(v.replace(",", "."));

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function CaloriesScreen() {
  const [data, setData] = useState<CalorieDay | null>(null);
  const [products, setProducts] = useState<PantryItem[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [day, setDay] = useState(todayISO());
  const [source, setSource] = useState<{
    kind: "product" | "recipe";
    id: number;
  } | null>(null);
  const [picker, setPicker] = useState(false);
  const [meal, setMeal] = useState<MealType>("comida");
  const [quantity, setQuantity] = useState("1");
  const [portion, setPortion] = useState("1");
  const [manualKcal, setManualKcal] = useState("");
  const [burnKcal, setBurnKcal] = useState("");
  const [savingBurn, setSavingBurn] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load(targetDay = day) {
    try {
      const [cal, pantry, rec] = await Promise.all([
        api<CalorieDay>(`/api/calories/day?day=${targetDay}`),
        api<PantryItem[]>("/api/pantry/items"),
        api<Recipe[]>("/api/recipes"),
      ]);
      setData(cal);
      setProducts(pantry);
      setRecipes(rec);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudieron cargar las calorías",
      );
    }
  }
  useEffect(() => {
    void load();
  }, [day]);
  // Recarga los datos cada vez que entras en la pestaña.
  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [day]),
  );

  function changeDay(delta: number) {
    const d = new Date(`${day}T12:00:00`);
    d.setDate(d.getDate() + delta);
    setDay(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
  }

  const sourceProduct =
    source?.kind === "product"
      ? products.find((p) => p.product_id === source.id)
      : undefined;
  const sourceRecipe =
    source?.kind === "recipe"
      ? recipes.find((r) => r.id === source.id)
      : undefined;
  const sourceName =
    sourceProduct?.name ||
    sourceRecipe?.name ||
    (source ? "" : "Elegir alimento o receta");
  const estimatedKcal = () => {
    if (!source) return null;
    const q = n(quantity) || 0;
    const p = n(portion) || 0;
    if (sourceProduct) {
      const k = sourceProduct.kcal_per_100;
      if (k != null && k > 0) return k * q * p;
      const m = n(manualKcal);
      return Number.isFinite(m) && m > 0 ? m * p : null;
    }
    const total = sourceRecipe?.total_kcal || 0;
    return total > 0 ? total * p : null;
  };

  async function addEntry() {
    if (!source) {
      setError("Elige primero un alimento o una receta.");
      return;
    }
    const q = n(quantity),
      p = n(portion);
    if (!Number.isFinite(q) || q <= 0) {
      setError("Escribe una cantidad válida.");
      return;
    }
    if (!Number.isFinite(p) || p <= 0) {
      setError("La porción debe ser mayor que 0.");
      return;
    }
    const body: { [k: string]: unknown } = {
      eaten_on: day,
      meal_type: meal,
      quantity: q,
      portion: p,
    };
    if (source.kind === "product") {
      body.product_id = source.id;
      const m = n(manualKcal);
      if (Number.isFinite(m) && m > 0) {
        const k = sourceProduct?.kcal_per_100;
        if (!(k != null && k > 0)) body.kcal = m * p; // kcal del alimento completo, repartidas por porción
      }
    } else body.recipe_id = source.id;
    setSaving(true);
    setError("");
    try {
      await api("/api/calories/entries", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setSource(null);
      setQuantity("1");
      setPortion("1");
      setManualKcal("");
      setPicker(false);
      await load();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo añadir la entrada.",
      );
    } finally {
      setSaving(false);
    }
  }
  // El campo de gasto siempre refleja el valor del día que se está viendo.
  useEffect(() => {
    setBurnKcal(data && data.day === day && data.burned_kcal ? String(data.burned_kcal) : "");
  }, [day, data?.day, data?.burned_kcal]);

  async function saveBurn() {
    const k = n(burnKcal);
    if (!Number.isFinite(k) || k < 0) {
      setError("Escribe un gasto calórico válido (0 o más).");
      return;
    }
    setSavingBurn(true);
    setError("");
    try {
      await api(`/api/calories/burn/${day}`, {
        method: "PUT",
        body: JSON.stringify({ burned_on: day, kcal: k }),
      });
      await load();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo guardar el gasto calórico.",
      );
    } finally {
      setSavingBurn(false);
    }
  }
  async function remove(id: number) {
    try {
      await api(`/api/calories/entries/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo borrar.");
    }
  }

  return (
    <Screen>
      <PageTitle
        eyebrow="TU DÍA A DÍA"
        title="Calorías"
        subtitle="Apunta lo que comes en el día: alimentos de tu despensa o recetas, con sus kcal, y elige si fue desayuno, comida, cena…"
      />
      {error ? <Notice tone="error" message={error} /> : null}
      <Row style={{ alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => changeDay(-1)}
          style={{ padding: 8 }}
        >
          <Ionicons name="chevron-back" size={22} color={c.greenDark} />
        </Pressable>
        <Text style={{ fontWeight: "800", color: c.ink, fontSize: 16 }}>
          {day}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => changeDay(1)}
          style={{ padding: 8 }}
        >
          <Ionicons name="chevron-forward" size={22} color={c.greenDark} />
        </Pressable>
      </Row>
      <Card tone="green">
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ gap: 4 }}>
            <Text style={ui.muted}>Consumido</Text>
            <Text style={[ui.big, { fontSize: 24 }]}>
              {Math.round(data?.total_kcal || 0)} kcal
            </Text>
            <Text style={ui.muted}>
              Quemadas: {Math.round(data?.burned_kcal || 0)} kcal
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 4 }}>
            {MEALS.filter((m) => (data?.by_meal?.[m] || 0) > 0).map((m) => (
              <Text key={m} style={ui.muted}>
                {MEAL_LABEL[m]}: {Math.round(data?.by_meal?.[m] || 0)} kcal
              </Text>
            ))}
          </View>
        </Row>
        <View
          style={{
            marginTop: 6,
            paddingVertical: 10,
            paddingHorizontal: 14,
            borderRadius: 13,
            borderWidth: 1,
            // Déficit (comes menos de lo que quemas) = verde · Superávit = rojo
            borderColor: (data?.net_kcal || 0) <= 0 ? c.greenDark : c.danger,
            backgroundColor: (data?.net_kcal || 0) <= 0 ? c.greenSoft : c.coralSoft,
          }}
        >
          <Text
            style={{
              fontWeight: "800",
              color: (data?.net_kcal || 0) <= 0 ? c.greenDark : c.danger,
            }}
          >
            {(data?.net_kcal || 0) <= 0
              ? `Déficit del día: ${Math.round(Math.abs(data?.net_kcal || 0))} kcal`
              : `Superávit del día: ${Math.round(data?.net_kcal || 0)} kcal`}
          </Text>
          <Text style={ui.muted}>
            Consumido − quemado = {Math.round(data?.total_kcal || 0)} −{" "}
            {Math.round(data?.burned_kcal || 0)} = {Math.round(data?.net_kcal || 0)}
          </Text>
        </View>
        <Row>
          <Field
            label="Gasto calórico del día (kcal quemadas)"
            keyboardType="decimal-pad"
            value={burnKcal}
            onChangeText={setBurnKcal}
            placeholder="Ej. 350"
          />
          <PrimaryButton
            title={savingBurn ? "Guardando…" : "Guardar gasto"}
            icon="flame"
            secondary
            onPress={saveBurn}
            disabled={savingBurn}
          />
        </Row>
      </Card>
      <Card>
        <SectionTitle
          title="Añadir al día"
          detail={
            sourceName !== "Elegir alimento o receta" ? sourceName : undefined
          }
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
          {MEALS.map((m) => (
            <Pressable
              key={m}
              onPress={() => setMeal(m)}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: meal === m ? c.green : c.line,
                backgroundColor: meal === m ? c.greenSoft : "#FCFCF9",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: meal === m ? c.greenDark : c.muted,
                }}
              >
                {MEAL_LABEL[m]}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPicker((v) => !v)}
          style={{
            minHeight: 46,
            borderWidth: 1,
            borderColor: c.line,
            borderRadius: 13,
            paddingHorizontal: 12,
            justifyContent: "center",
          }}
        >
          <Text style={{ color: source ? c.ink : c.muted }}>
            {source ? sourceName : "Elegir alimento o receta"}
          </Text>
        </Pressable>
        {picker ? (
          <View style={{ maxHeight: 240, borderWidth: 1, borderColor: c.line, borderRadius: 12 }}>
            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 240 }}
            >
            {recipes.map((r) => (
              <Pressable
                key={`r${r.id}`}
                onPress={() => {
                  setSource({ kind: "recipe", id: r.id });
                  setPicker(false);
                }}
                style={{
                  padding: 11,
                  borderBottomWidth: 1,
                  borderBottomColor: c.line,
                  backgroundColor: "#FFFEFA",
                }}
              >
                <Text style={ui.itemTitle}>👩‍🍳 {r.name}</Text>
                <Text style={ui.muted}>
                  Receta · {Math.round(r.total_kcal)} kcal totales
                </Text>
              </Pressable>
            ))}
            {products.map((p) => (
              <Pressable
                key={`p${p.product_id}`}
                onPress={() => {
                  setSource({ kind: "product", id: p.product_id });
                  setPicker(false);
                }}
                style={{
                  padding: 11,
                  borderBottomWidth: 1,
                  borderBottomColor: c.line,
                  backgroundColor: "#FFFEFA",
                }}
              >
                <Text style={ui.itemTitle}>{p.name}</Text>
                <Text style={ui.muted}>
                  {p.kcal_per_100
                    ? `${p.kcal_per_100} kcal / 100 ${p.unit === "ud" ? "ud" : p.unit}`
                    : "sin kcal guardadas"}{" "}
                  · {p.quantity} {p.unit} en despensa
                </Text>
              </Pressable>
            ))}
            </ScrollView>
          </View>
        ) : null}
        {source ? (
          <View style={{ gap: 10 }}>
            <Row>
              <Field
                label={source.kind === "product" ? "Cantidad" : "Raciones"}
                keyboardType="decimal-pad"
                value={quantity}
                onChangeText={setQuantity}
              />
              <Field
                label="Porción (1 = todo, 0.5 = mitad)"
                keyboardType="decimal-pad"
                value={portion}
                onChangeText={setPortion}
              />
            </Row>
            {source.kind === "product" && !sourceProduct?.kcal_per_100 ? (
              <Field
                label="Kcal de esta cantidad (el alimento no tiene kcal guardadas)"
                keyboardType="decimal-pad"
                value={manualKcal}
                onChangeText={setManualKcal}
                placeholder="Ej. 350"
              />
            ) : null}
            {estimatedKcal() != null ? (
              <Text style={{ color: c.greenDark, fontWeight: "700" }}>
                ≈ {Math.round(estimatedKcal() || 0)} kcal
              </Text>
            ) : null}
            <PrimaryButton
              title={saving ? "Añadiendo…" : "Añadir al día"}
              icon="add"
              onPress={addEntry}
              disabled={saving}
            />
          </View>
        ) : null}
      </Card>
      <SectionTitle
        title="Lo comido este día"
        detail={`${data?.entries.length || 0} entradas`}
      />
      {(data?.entries.length || 0) === 0 ? (
        <EmptyState
          title="Todavía no has apuntado nada"
          detail="Añade alimentos o recetas arriba y se sumarán aquí por comida."
        />
      ) : (
        MEALS.filter((m) => data?.entries.some((e) => e.meal_type === m)).map(
          (m) => (
            <Card key={m}>
              <Text style={{ fontWeight: "800", color: c.ink }}>
                {MEAL_LABEL[m]}
              </Text>
              {data!.entries
                .filter((e) => e.meal_type === m)
                .map((e) => (
                  <Row key={e.id} style={{ justifyContent: "space-between" }}>
                    <Text style={{ flex: 1, color: c.ink }}>
                      {e.name}
                      {e.portion !== 1 ? ` · ${e.portion} porción` : ""}
                    </Text>
                    <Text style={ui.muted}>{Math.round(e.kcal)} kcal</Text>
                    <Pressable
                      onPress={() => remove(e.id)}
                      style={{ paddingLeft: 8 }}
                    >
                      <Ionicons
                        name="close-circle-outline"
                        size={21}
                        color={c.muted}
                      />
                    </Pressable>
                  </Row>
                ))}
            </Card>
          ),
        )
      )}
    </Screen>
  );
}
