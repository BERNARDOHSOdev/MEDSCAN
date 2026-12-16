const Profile = require("../models/Profile");

async function personExists(userId, personId) {
  if (personId === "self") return true;
  const profile = await Profile.findOne({ userId });
  return Boolean(profile?.relatives?.some(person => person.id === personId));
}

// Name and age of the person a record belongs to: the account holder or one of
// the relatives in their profile.
async function personInfo(user, personId) {
  if (personId === "self") return { id: "self", name: user.name, age: user.age ?? null };
  const profile = await Profile.findOne({ userId: user._id }).lean();
  const relative = profile?.relatives?.find(person => person.id === personId);
  return relative ? { id: personId, name: relative.name, age: relative.age ?? null } : null;
}

module.exports = { personExists, personInfo };
