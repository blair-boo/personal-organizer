import { useAuth } from '../auth/AuthContext';
import { contarFila } from '../lib/offline/fila';
import { useDialogos } from './Dialogo';

/** Sair apaga tudo do aparelho, inclusive o que ainda não foi enviado: pergunta antes. */
export function useSair() {
  const { signOut } = useAuth();
  const { confirmar } = useDialogos();
  return async function sair() {
    const pendentes = await contarFila();
    if (pendentes > 0) {
      const ok = await confirmar({
        titulo: 'Há alterações sem enviar',
        mensagem: `${pendentes === 1 ? '1 alteração feita' : `${pendentes} alterações feitas`} sem internet ainda não ${pendentes === 1 ? 'foi enviada' : 'foram enviadas'}. Se você sair agora, ${pendentes === 1 ? 'ela será perdida' : 'elas serão perdidas'}.`,
        confirmarRotulo: 'Sair e perder',
        perigoso: true,
      });
      if (!ok) return;
    }
    await signOut();
  };
}
