import mongoose from 'mongoose';

let supported;

/** Transactions need a replica set (MongoDB Atlas has one; a default local install does not). */
async function supportsTransactions() {
  if (supported === undefined) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  }
  return supported;
}

/**
 * Run several writes as one transaction when the server allows it. Without
 * transactions, work(null) still relies on atomic conditional updates and unique
 * indexes, so two users can never take the same copy.
 */
export async function withTransaction(work) {
  if (!(await supportsTransactions())) return work(null);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
}
