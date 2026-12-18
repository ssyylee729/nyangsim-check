import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { todayKey } from '@/lib/dates';

const BACKUP_APP = 'nyangsim-check';
const BACKUP_VERSION = 1;

type Row = Record<string, string | number | null>;

/** 테이블 이름과 컬럼. 백업 파일에서 이 컬럼만 골라 넣는다. */
const TABLES = {
  meals: ['id', 'date', 'slot', 'text', 'confession', 'created_at'],
  days: ['date', 'score', 'memo'],
  weekly_reviews: ['week_start', 'answers', 'summary'],
  settings: ['key', 'value'],
  habits: ['id', 'name', 'emoji', 'archived', 'created_at'],
  habit_logs: ['date', 'habit_id'],
} as const;
type Table = keyof typeof TABLES;

export type Backup = { app: string; version: number; exportedAt: string } & Record<Table, Row[]>;

export type BackupStats = { meals: number; days: number };

async function dump(db: SQLiteDatabase): Promise<Backup> {
  const backup = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString() } as Backup;
  for (const t of Object.keys(TABLES) as Table[]) {
    backup[t] = await db.getAllAsync<Row>(`SELECT ${TABLES[t].join(', ')} FROM ${t}`);
  }
  return backup;
}

/** 전체 기록을 JSON 파일로 만들어 공유 시트(카톡, 드라이브, 파일 저장 등)로 내보낸다. */
export async function exportBackup(db: SQLiteDatabase): Promise<BackupStats> {
  const backup = await dump(db);
  const json = JSON.stringify(backup);
  const name = `nyangsim-backup-${todayKey()}.json`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  } else {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    await file.write(json);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: '냥심체크 백업 저장하기' });
  }
  return { meals: backup.meals.length, days: backup.days.length };
}

/** 백업 파일을 고르게 하고 내용을 확인한다. 취소하면 null. */
export async function pickBackup(): Promise<{ backup: Backup; stats: BackupStats } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const text = asset.file ? await asset.file.text() : await new File(asset.uri).text();

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('백업 파일이 아니야');
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== BACKUP_APP || typeof b.version !== 'number') throw new Error('냥심체크 백업 파일이 아니야');
  if (b.version > BACKUP_VERSION) throw new Error('더 새 버전 앱에서 만든 백업이야. 앱을 업데이트해줘');
  for (const t of Object.keys(TABLES) as Table[]) {
    if (!Array.isArray(b[t])) b[t] = [];
  }
  const backup = b as Backup;
  return { backup, stats: { meals: backup.meals.length, days: backup.days.length } };
}

/** 지금 기록을 모두 지우고 백업 내용으로 바꾼다. 실패하면 아무것도 바뀌지 않는다. */
export async function restoreBackup(db: SQLiteDatabase, backup: Backup) {
  await db.withTransactionAsync(async () => {
    for (const t of Object.keys(TABLES) as Table[]) {
      const cols = TABLES[t];
      await db.runAsync(`DELETE FROM ${t}`);
      const sql = `INSERT OR REPLACE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
      for (const row of backup[t]) {
        await db.runAsync(sql, cols.map((c) => row[c] ?? null));
      }
    }
  });
}
