import mongoose from 'mongoose';
import { connectDatabase } from '../config/database';
import { ClientDevice } from '../domain/client-device/model';
import { classifyClientDeviceSearchFields } from '../domain/client-device/search-fields';
import { rebuildClientDeviceSearchFields } from '../domain/client-device/service';

const hasFlag = (name: string) => process.argv.includes(`--${name}`);

const run = async () => {
  const apply = hasFlag('apply');
  if (!apply) {
    console.log(
      'Dry run only lists counts. Re-run with --apply to rewrite stale nameKey and searchText fields.',
    );
  }

  await connectDatabase();

  if (!apply) {
    const items = await ClientDevice.find({}).lean();
    const classified = classifyClientDeviceSearchFields(items);
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          scanned: items.length,
          stale: classified.stale.length,
          alreadyConsistent: classified.consistent.length,
          conflicts: classified.conflicts,
        },
        null,
        2,
      ),
    );
    return;
  }

  const result = await rebuildClientDeviceSearchFields();
  console.log(JSON.stringify({ dryRun: false, ...result }, null, 2));
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => undefined);
  });
