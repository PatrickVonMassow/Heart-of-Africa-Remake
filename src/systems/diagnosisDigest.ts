import { DIAGNOSIS_ANALYSIS } from '../config/balance'
import type { Strings } from '../i18n/types'
import type { diagnosisAnalysisSection } from './diagnosisAnalysis'
import type { AttributionCause } from './diagnosisAttribution'
import type { DiagnosisPreset } from './presetDiagnosis'

type Analysis = ReturnType<typeof diagnosisAnalysisSection>

export interface DiagnosisDigestSection {
  preset: DiagnosisPreset
  analysis: Analysis
  analysisSummary: { start: number; count: number }
}

export function diagnosisAnalysisLines(
  analysis: Analysis, preset: DiagnosisPreset, t: Strings['benchmark']['diagnosisAnalysis'],
  phaseLabel: (phase: string) => string = (phase) => phase, presetLabel = preset as string,
): string[] {
  const pct = (share: number) => `${(share * 100).toFixed(1)} %`
  const lines: string[] = []
  for (const { phase, baselines } of analysis.attribution) {
    const row = baselines.find(({ probe }) => probe === `${preset}-baseline`) ?? baselines[0]
    if (!row) continue
    const shares = DIAGNOSIS_ANALYSIS.budgetLinesMs.map((line) => t.over(pct(row.shares.over[String(line)] ?? 0), line))
    const causes = Object.entries(row.attribution.byCause)
      .map(([cause, n]) => `${t.causes[cause as AttributionCause]} ${n}`).join(', ') || t.none
    lines.push(t.budget(phaseLabel(phase), shares.join(' · '), row.shares.hitchesPerMinute.toFixed(1), causes,
      pct(row.attribution.unattributedShare), row.attribution.overheadMedianMs.toFixed(2)))
  }
  const neutral = analysis.hitchFixes.filter(({ invisibleFix }) => invisibleFix).length
  lines.push(t.hitches(presetLabel, analysis.hitches.length, analysis.hitchesUnattributed, neutral, analysis.hitchFixes.length - neutral))
  lines.push(t.readiness(presetLabel, analysis.coldCosts.filter(({ firstUse }) => firstUse).length, analysis.invalidRows.length))
  const plan = analysis.followUps
  if (plan) {
    lines.push(t.followUps(presetLabel, plan.planned.length, plan.planned.filter(({ measured }) => measured).length, plan.unmeasured.length))
    for (const { rule, route, probe, reasonArgs } of plan.planned) {
      const args = rule === 'winner-second-route' && reasonArgs ? [phaseLabel(reasonArgs[0]), reasonArgs[1]] : reasonArgs
      lines.push(t.followUp(t.rules[rule], phaseLabel(route), probe, args ? t.reasons[rule](args) : ''))
    }
    for (const { rule, route, probe, exclusion } of plan.unmeasured) {
      const detail = exclusion === 'route' ? t.routeExcluded
        : exclusion === 'budget' ? t.budgetSpent(Math.round(plan.budgetMs / 60_000)) : ''
      lines.push(t.unmeasured(t.rules[rule], phaseLabel(route), probe, detail))
    }
  }
  for (const { route, pair, complete, interaction, additive } of analysis.interactions) {
    if (complete && interaction !== undefined) lines.push(t.interaction(phaseLabel(route), pair, interaction.toFixed(2), additive === true))
  }
  const ms = (value: number | null | undefined) => value === null || value === undefined ? '–' : value.toFixed(2)
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
  for (const entry of analysis.phaseAttribution ?? []) {
    const phase = phaseLabel(entry.phase)
    lines.push(t.groups(phase, ms(entry.frameMs), entry.groups.slice(0, 6)
      .map(({ group, draws, triangles }) => `${group} ${draws}/${triangles}`).join(', ') || t.none))
    lines.push(t.cpu(phase, ms(entry.cpu.gameSystemsMs), ms(entry.cpu.renderSubmitMs), entry.cpu.systems.slice(0, 8)
      .map(({ system, ms: value }) => `${system} ${value.toFixed(2)}`).join(', ') || t.none))
    lines.push(t.gpu(phase, entry.gpuPasses.map(({ pass, ms: value }) => `${pass} ${value.toFixed(2)}`).join(', ') || t.none))
    const uploads = entry.uploads
    lines.push(t.uploads(phase,
      uploads ? Object.entries(uploads.bytesPerFrame).sort((a, b) => b[1] - a[1]).map(([group, bytes]) => `${group} ${kb(bytes)}`).join(', ') || t.none : t.none,
      uploads ? uploads.causes.slice(0, 3).map((cause) => `${cause.group}/${cause.source} ${t.uploadKinds[cause.kind]} ${kb(cause.bytesPerFrame)}`).join(', ') || t.none : t.none))
    lines.push(t.uncovered(phase, ms(entry.uncovered.gcHeapMs), ms(entry.uncovered.pipelineCompileMs),
      ms(entry.uncovered.presentationWaitMs), ms(entry.uncovered.unattributedMs),
      Object.entries(entry.hitchCauses).map(([cause, n]) => `${t.causes[cause as AttributionCause]} ${n}`).join(', ') || t.none))
  }
  const gapCauses = Object.entries(analysis.gapCauses ?? {})
  if (gapCauses.length) {
    lines.push(t.gapCauses(presetLabel, gapCauses
      .map(([cause, n]) => `${t.gapCauseNames[cause as keyof typeof t.gapCauseNames]} ${n}`).join(', ')))
  }
  for (const { route, baselineMs, levers } of analysis.cairoLevers ?? []) {
    lines.push(t.cairoLevers(phaseLabel(route), baselineMs.toFixed(2), levers
      .map(({ probe, savedMs }) => `${probe} ${savedMs >= 0 ? '+' : ''}${savedMs.toFixed(2)} ms`).join(', ') || t.none))
  }
  if (analysis.environment.drifted) {
    lines.push(t.drift(presetLabel, pct(analysis.environment.cpuReferenceDrift), analysis.environment.dimensionsChanged))
  }
  return lines
}
