import { Paths, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { FieldRecord } from '@/types/field';

export class ExportService {
  /**
   * Exports all records to a CSV file and opens the sharing dialog.
   */
  static async exportRecordsToCsv(records: FieldRecord[]): Promise<void> {
    if (records.length === 0) {
      throw new Error('No records to export');
    }

    const headers = [
      'ID',
      'Title',
      'Category',
      'Created At',
      'Updated At',
      'Latitude',
      'Longitude',
      'Accuracy',
      'Admin Level 0',
      'Admin Level 1',
      'Admin Level 2',
      'Notes',
      'Media Count',
    ];

    const rows = records.map((r) => [
      r.id,
      this.escapeCsv(r.title),
      r.category,
      r.createdAt,
      r.updatedAt,
      r.location?.latitude ?? '',
      r.location?.longitude ?? '',
      r.location?.accuracy ?? '',
      this.escapeCsv(r.adminContext?.admin0Name ?? ''),
      this.escapeCsv(r.adminContext?.admin1Name ?? ''),
      this.escapeCsv(r.adminContext?.admin2Name ?? ''),
      this.escapeCsv(r.notes),
      r.media.length,
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.join(',')),
    ].join('\n');

    const fileName = `zamar_export_${new Date().getTime()}.csv`;
    
    // New API usage
    const file = new File(Paths.cache, fileName);
    file.write(csvContent);

    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('Sharing is not available on this device');
    }

    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export Records CSV',
      UTI: 'public.comma-separated-values-text',
    });
  }

  /**
   * Shares a captured image URI.
   */
  static async shareImage(uri: string, title: string): Promise<void> {
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('Sharing is not available on this device');
    }

    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      dialogTitle: `Share ${title}`,
      UTI: 'public.png',
    });
  }

  private static escapeCsv(value: string): string {
    if (!value) return '';
    const clean = value.replace(/"/g, '""');
    return `"${clean}"`;
  }
}
