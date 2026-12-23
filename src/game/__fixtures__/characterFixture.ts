import { placeholderWorld } from '../../content/placeholderWorld';
import { criarFicha, rascunhoViajante } from '../character';

/**
 * Fixture de teste: ficha do Viajante (Batedor) criada pelo mesmo caminho da
 * interface, a partir do pacote placeholder. Não é cânone nem estado de jogo.
 */
export const fichaViajantePlaceholder = criarFicha(rascunhoViajante(), placeholderWorld);
