'use server';

import { revalidatePath } from 'next/cache';
import { can, getAdminUser } from '@/lib/admin';
import { logActivity } from '@/lib/activity';
import { ADMIN_HOME } from '@/lib/adminRoutes';
import { matrixChanges } from '@/lib/riskMatrix';
import { getActiveMatrix, getMatrixVersion, saveMatrix } from '@/lib/riskMatrixStore';

/**
 * Saves the risk matrix from the Risk matrix page as a new version (the old ones stay). New applications are rated with
 * it from now on; existing ones keep their rating until someone recalculates them on their page. The activity log gets
 * every value that changed. `restoreId`: save an earlier version again (or 'default' for the built-in matrix).
 */
export async function saveRiskMatrix(input, note, restoreId = null) {
  const user = await getAdminUser();
  if (!user) return { error: 'Please sign in again.' };
  if (!can(user, 'matrix')) return { error: 'Your role does not allow changing the risk matrix.' };
  note = String(note ?? '').trim().slice(0, 500);
  if (note.length < 5) return { error: 'Please describe the change (at least 5 characters), e.g. "Compliance review Dec 2026: Turkey to Medium".' };

  try {
    const current = await getActiveMatrix();
    let source = input;
    let restored = null;
    if (restoreId === 'default') {
      source = {};
      restored = 'the default matrix';
    } else if (restoreId) {
      const v = await getMatrixVersion(restoreId);
      if (!v) return { error: 'That version was not found.' };
      source = v.matrix;
      restored = v.label;
    }
    const { id, matrix } = await saveMatrix(source, note, user.email);
    const changes = matrixChanges(current.matrix, matrix);
    await logActivity(user, {
      action: 'matrix_saved',
      targetType: 'risk_matrix',
      targetId: id,
      summary: `${restored ? `Restored ${restored} as` : 'Saved'} risk matrix version ${id} (${changes.length} change${changes.length === 1 ? '' : 's'}): ${note}`,
      details: { note, previous: current.label, changes: changes.slice(0, 300), more: Math.max(0, changes.length - 300) }
    });
    revalidatePath(`${ADMIN_HOME}/risk-matrix`);
    return { ok: true, id, changes: changes.length };
  } catch (err) {
    if (err.errors) return { error: err.errors.slice(0, 8).join(' ') };
    console.error('[admin] save risk matrix:', err.message);
    return { error: 'Could not save the matrix. Has the database been migrated (npm run db:migrate)?' };
  }
}
