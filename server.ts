import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '64kb' }));

function createDecisionsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function safeStr(value: unknown, maxLen = 80): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

const RUN_GRADE_CRITERIA = [
  'Novice Crawler: Fell early on Floor 1 with few defeats and minimal loot gathered.',
  'Dungeon Delver: Cleared rooms steadily, opened chests, or reached mid-run with solid effort.',
  'Crypt Raider: Strong combat balance, multiple chests or heavy clears, low wasted potions.',
  'Emerald Champion: Cleared Floor 2 or 3 with disciplined dodging, high kills, and rich loot.',
  'Mythic Warden-Slayer: Defeated the Obsidian Warden boss with commanding damage control and mastery.',
];

const SYNERGY_CRITERIA = [
  'Weak fit: Lower power or misaligned role compared to equipped gear on this floor.',
  'Situational: Minor tradeoff or niche secondary perk worth holding briefly.',
  'Strong upgrade: Clear power boost or stat advantage for upcoming dungeon rooms.',
  'Signature relic: High-rarity centerpiece gear that materially elevates combat output.',
];

app.post('/api/evaluate-run', async (req: Request, res: Response) => {
  const decisionsAi = createDecisionsClient();
  if (!decisionsAi) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add your key in Secrets to enable calibrated run grading.',
    });
    return;
  }

  const body = req.body ?? {};
  const telemetry = {
    outcome: safeStr(body.outcome, 24) || 'defeat',
    floorReached: clampNum(body.floorReached, 1, 4, 1),
    floorName: safeStr(body.floorName, 40) || 'Mossy Crypt',
    bossDefeated: Boolean(body.bossDefeated),
    enemiesDefeated: clampNum(body.enemiesDefeated, 0, 5000, 0),
    meleeKills: clampNum(body.meleeKills, 0, 5000, 0),
    rangedKills: clampNum(body.rangedKills, 0, 5000, 0),
    artifactKills: clampNum(body.artifactKills, 0, 5000, 0),
    damageDealt: clampNum(body.damageDealt, 0, 500000, 0),
    damageTaken: clampNum(body.damageTaken, 0, 50000, 0),
    dodgesPerformed: clampNum(body.dodgesPerformed, 0, 5000, 0),
    potionsUsed: clampNum(body.potionsUsed, 0, 500, 0),
    chestsOpened: clampNum(body.chestsOpened, 0, 500, 0),
    cratesBroken: clampNum(body.cratesBroken, 0, 500, 0),
    emeraldsCollected: clampNum(body.emeraldsCollected, 0, 50000, 0),
    secretsFound: clampNum(body.secretsFound, 0, 50, 0),
    keysFound: clampNum(body.keysFound, 0, 50, 0),
    trapsTriggered: clampNum(body.trapsTriggered, 0, 500, 0),
    xpEarned: clampNum(body.xpEarned, 0, 500000, 0),
    playerLevel: clampNum(body.playerLevel, 1, 999, 1),
    elapsedSeconds: clampNum(body.elapsedSeconds, 1, 36000, 1),
    heroPower: clampNum(body.heroPower, 1, 999, 10),
    score: clampNum(body.score, 0, 5000000, 0),
  };

  try {
    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-2',
      input: [
        {
          type: 'text',
          text:
            'Evaluate this completed action-RPG dungeon run telemetry objectively based on combat execution, exploration, survival, and boss progression.\n' +
            JSON.stringify(telemetry),
        },
      ],
      questions: {
        run_grade: {
          type: 'score',
          instructions:
            'Rate the overall mastery of this dungeon run on the 5-level rubric using outcome, floorReached, bossDefeated, enemiesDefeated, damageTaken, chestsOpened, and elapsedSeconds.',
          criteria: RUN_GRADE_CRITERIA,
        },
        playstyle: {
          type: 'choice',
          instructions:
            'Which single playstyle archetype best matches the combat and exploration metrics in this run?',
          criteria: {
            berserker: 'High meleeKills ratio, aggressive close-range damage dealt, trades hits directly.',
            ranger: 'Substantial rangedKills from bow attacks, keeps distance and manages positioning.',
            treasure_hunter: 'Prioritizes chestsOpened, cratesBroken, and emeraldsCollected relative to kills.',
            tactician: 'Strong use of artifactKills, frequent dodgesPerformed, and efficient potion usage.',
            survivor: 'Low damageTaken relative to floor duration with cautious pacing and high endurance.',
          },
        },
        eligible_bonus_chest: {
          type: 'noul',
          instructions:
            'Did this run earn a Bonus Royal Relic Chest? Award yes when the player showed standout effort: either defeated the boss, reached Floor 2+ with at least 12 kills, opened 2+ chests with solid kills, or achieved strong combat efficiency.',
          criteria: {
            true_description: 'Cleared meaningful dungeon challenges, slew many foes, or looted thoroughly.',
            false_description: 'Very brief or unsuccessful early defeat with few kills and little exploration.',
          },
        },
        survival_mastery: {
          type: 'noul',
          instructions:
            'Did the player demonstrate disciplined damage avoidance (moderate or low damageTaken relative to enemiesDefeated and floorReached, supported by dodgesPerformed)?',
          criteria: {
            true_description: 'Good damage control, well-timed dodges, and clean survival management.',
            false_description: 'Took heavy damage quickly relative to kills or relied heavily on potions early.',
          },
        },
      },
    });

    if (!result.answers) {
      res.status(400).json({
        error: 'Run evaluation was blocked or returned no answers.',
        feedback: result.prompt_feedback ?? null,
      });
      return;
    }

    const gradeAns = result.answers.run_grade;
    const styleAns = result.answers.playstyle;
    const bonusAns = result.answers.eligible_bonus_chest;
    const survivalAns = result.answers.survival_mastery;

    const topLevelIndex =
      gradeAns?.type === 'score'
        ? Number(
            Object.entries(gradeAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0] ?? '0',
          )
        : 0;

    res.json({
      runGrade:
        gradeAns?.type === 'score'
          ? {
              score: gradeAns.score,
              normalized: gradeAns.score / (RUN_GRADE_CRITERIA.length - 1),
              confidence: gradeAns.confidence,
              topLevelIndex,
              legend: gradeAns.legend,
              probabilities: gradeAns.probabilities,
            }
          : null,
      playstyle:
        styleAns?.type === 'choice'
          ? {
              choice: styleAns.choice,
              confidence: styleAns.confidence,
              probabilities: styleAns.probabilities,
            }
          : null,
      eligibleBonusChest:
        bonusAns?.type === 'noul'
          ? {
              probability: bonusAns.noul,
              confidence: bonusAns.confidence,
              awarded: bonusAns.noul >= 0.55,
            }
          : null,
      survivalMastery:
        survivalAns?.type === 'noul'
          ? {
              probability: survivalAns.noul,
              confidence: survivalAns.confidence,
              passed: survivalAns.noul >= 0.55,
            }
          : null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to evaluate run.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/appraise-loot', async (req: Request, res: Response) => {
  const decisionsAi = createDecisionsClient();
  if (!decisionsAi) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add your key in Secrets to appraise gear.',
    });
    return;
  }

  const body = req.body ?? {};
  const payload = {
    candidate: {
      name: safeStr(body.candidate?.name, 60),
      slot: safeStr(body.candidate?.slot, 24),
      rarity: safeStr(body.candidate?.rarity, 24),
      power: clampNum(body.candidate?.power, 1, 999, 10),
      damageBonus: clampNum(body.candidate?.damageBonus, 0, 500, 0),
      armorBonus: clampNum(body.candidate?.armorBonus, 0, 500, 0),
      speedBonus: clampNum(body.candidate?.speedBonus, -20, 100, 0),
      critBonus: clampNum(body.candidate?.critBonus, 0, 100, 0),
      perk: safeStr(body.candidate?.perk, 100),
      enchantment: body.candidate?.enchantment
        ? `${safeStr(body.candidate.enchantment.name, 40)} (${safeStr(body.candidate.enchantment.description, 80)})`
        : 'None',
      salvageValue: clampNum(body.candidate?.salvageValue, 0, 5000, 0),
    },
    equipped: body.equipped
      ? {
          name: safeStr(body.equipped.name, 60),
          rarity: safeStr(body.equipped.rarity, 24),
          power: clampNum(body.equipped.power, 1, 999, 10),
          damageBonus: clampNum(body.equipped.damageBonus, 0, 500, 0),
          armorBonus: clampNum(body.equipped.armorBonus, 0, 500, 0),
          speedBonus: clampNum(body.equipped.speedBonus, -20, 100, 0),
          critBonus: clampNum(body.equipped.critBonus, 0, 100, 0),
          perk: safeStr(body.equipped.perk, 100),
          enchantment: body.equipped.enchantment
            ? `${safeStr(body.equipped.enchantment.name, 40)} (${safeStr(body.equipped.enchantment.description, 80)})`
            : 'None',
        }
      : null,
    targetFloor: clampNum(body.targetFloor, 1, 4, 1),
    emeralds: clampNum(body.emeralds, 0, 999999, 0),
  };

  try {
    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-2',
      input: [
        {
          type: 'text',
          text:
            'Appraise this candidate dungeon gear piece compared against the currently equipped item in the same slot and the upcoming dungeon floor difficulty.\n' +
            JSON.stringify(payload),
        },
      ],
      questions: {
        upgrade_worth: {
          type: 'noul',
          instructions:
            'Is the candidate item a meaningful combat upgrade over the currently equipped item for this dungeon floor?',
          criteria: {
            true_description: 'Higher overall power, stronger key stats, or a clearly superior rarity/perk.',
            false_description: 'Lower or roughly equal power with no compelling perk advantage.',
          },
        },
        recommended_action: {
          type: 'choice',
          instructions: 'What is the smartest inventory action for this candidate item?',
          criteria: {
            equip_now: 'Clearly stronger for general dungeon combat right now.',
            keep_for_boss: 'Useful specialized armor, perk, or crit tradeoff worth holding for boss fights.',
            salvage_for_emeralds: 'Outclassed by equipped gear and better converted into emeralds.',
          },
        },
        synergy_tier: {
          type: 'score',
          instructions: 'Rate how well this candidate item fits the player progression on the target floor.',
          criteria: SYNERGY_CRITERIA,
        },
      },
    });

    if (!result.answers) {
      res.status(400).json({
        error: 'Gear appraisal was blocked or returned no answers.',
        feedback: result.prompt_feedback ?? null,
      });
      return;
    }

    const upgradeAns = result.answers.upgrade_worth;
    const actionAns = result.answers.recommended_action;
    const synergyAns = result.answers.synergy_tier;

    res.json({
      upgradeWorth:
        upgradeAns?.type === 'noul'
          ? {
              probability: upgradeAns.noul,
              confidence: upgradeAns.confidence,
              isUpgrade: upgradeAns.noul >= 0.55,
            }
          : null,
      recommendedAction:
        actionAns?.type === 'choice'
          ? {
              choice: actionAns.choice,
              confidence: actionAns.confidence,
              probabilities: actionAns.probabilities,
            }
          : null,
      synergyTier:
        synergyAns?.type === 'score'
          ? {
              score: synergyAns.score,
              normalized: synergyAns.score / (SYNERGY_CRITERIA.length - 1),
              confidence: synergyAns.confidence,
              legend: synergyAns.legend,
              probabilities: synergyAns.probabilities,
            }
          : null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to appraise loot item.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Blockforge Dungeons server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
