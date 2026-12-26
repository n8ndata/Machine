import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { buildSampleFactoryData } from './sampleFactoryData';

export async function seedSampleFactoryData(ownerId: string, operatorFallback: string): Promise<void> {
  const { machines: sampleMachines, logs, alerts } = buildSampleFactoryData(operatorFallback);

  // Batch 1: Create machines first so referential exists() check in rules passes
  try {
    const batch1 = writeBatch(db);
    for (const m of sampleMachines) {
      batch1.set(doc(db, 'machines', m.id), {
        ownerId,
        code: m.code,
        name: m.name,
        zone: m.zone,
        category: m.category,
        model: m.model,
        status: m.status,
        pmIntervalHours: m.pmIntervalHours,
        accumulatedHours: m.accumulatedHours,
        hoursSinceLastPm: m.hoursSinceLastPm,
        tempLimitC: m.tempLimitC,
        vibrationLimitMmS: m.vibrationLimitMmS,
        lastMaintenanceDate: m.lastMaintenanceDate,
        lastLogDate: m.lastLogDate,
        notes: m.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'machines (seed)');
  }

  // Batch 2: Create 10 days of realistic operation logs + 4 maintenance alerts
  try {
    const batch2 = writeBatch(db);

    for (const l of logs) {
      batch2.set(doc(db, 'machine_logs', l.id), {
        ownerId,
        machineId: l.machineId,
        machineCode: l.machineCode,
        machineName: l.machineName,
        logDate: l.logDate,
        shift: l.shift,
        operatorName: l.operatorName,
        status: l.status,
        runningHours: l.runningHours,
        downtimeHours: l.downtimeHours,
        outputUnits: l.outputUnits,
        defectUnits: l.defectUnits,
        temperatureC: l.temperatureC,
        vibrationMmS: l.vibrationMmS,
        notes: l.notes,
        createdAt: serverTimestamp(),
      });
    }

    for (const a of alerts) {
      batch2.set(doc(db, 'maintenance_alerts', a.id), {
        ownerId,
        machineId: a.machineId,
        machineCode: a.machineCode,
        machineName: a.machineName,
        alertType: a.alertType,
        priority: a.priority,
        status: a.status,
        title: a.title,
        description: a.description,
        dueDate: a.dueDate,
        assignedTo: a.assignedTo,
        resolutionNotes: a.resolutionNotes,
        resolvedAt: a.resolvedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'machine_logs/alerts (seed)');
  }
}
