import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Card, Field, Notice, PageTitle, PrimaryButton, Screen, styles } from "../src/components/ui";
import { theme } from "../src/constants/theme";
import { useAuth } from "../src/lib/auth";

const c = theme.colors;

export default function LoginScreen() {
  const { authError, configured, signIn, signUp } = useAuth();
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async () => {
    setError("");
    setMessage("");
    if (!email.trim() || password.length < 8) {
      setError("Introduce tu correo y una contraseña de al menos 8 caracteres.");
      return;
    }
    setBusy(true);
    try {
      if (creatingAccount) {
        const needsConfirmation = await signUp(email.trim(), password);
        if (needsConfirmation) {
          setMessage("Cuenta creada. Revisa tu correo para confirmar la dirección antes de iniciar sesión.");
        }
      } else {
        await signIn(email.trim(), password);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageTitle title={creatingAccount ? "Crea tu cuenta." : "Bienvenida a Cesmida."} subtitle="Tus datos de despensa y finanzas solo estarán disponibles para tu cuenta." />
      {!configured ? <Notice tone="error" message="Falta configurar EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en el despliegue." /> : null}
      {authError ? <Notice tone="error" message={authError} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {message ? <Notice tone="success" message={message} /> : null}
      <Card>
        <Field label="Correo electrónico" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <Field label="Contraseña" autoCapitalize="none" autoComplete={creatingAccount ? "new-password" : "current-password"} secureTextEntry value={password} onChangeText={setPassword} />
        <PrimaryButton title={busy ? "Un momento…" : creatingAccount ? "Crear cuenta" : "Iniciar sesión"} onPress={() => void submit()} disabled={busy || !configured} />
        <Pressable accessibilityRole="button" onPress={() => { setCreatingAccount(!creatingAccount); setError(""); setMessage(""); }}>
          <Text style={{ color: c.greenDark, textAlign: "center", fontWeight: "700" }}>
            {creatingAccount ? "Ya tengo una cuenta · Iniciar sesión" : "¿Primera vez? · Crear cuenta"}
          </Text>
        </Pressable>
      </Card>
      <View>
        <Text style={[styles.itemMeta, { textAlign: "center" }]}>Cada cuenta mantiene sus propios alimentos, recetas, compras y finanzas.</Text>
      </View>
    </Screen>
  );
}
