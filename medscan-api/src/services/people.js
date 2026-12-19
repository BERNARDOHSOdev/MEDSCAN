const Profile = require("../models/Profile");
const { ageFrom } = require("./relatives");

async function personExists(userId, personId) {
  if (personId === "self") return true;
  const profile = await Profile.findOne({ userId });
  return Boolean(profile?.relatives?.some(person => person.id === personId));
}

// The person a record belongs to: the account holder or one of the relatives
// in their profile. Age comes from the birth date when there is one.
async function personInfo(user, personId) {
  if (personId === "self") {
    return { id: "self", name: user.name, age: user.birthDate ? ageFrom(user.birthDate) : user.age ?? null, sex: user.sex || "", pregnant: user.pregnant === true };
  }
  const profile = await Profile.findOne({ userId: user._id }).lean();
  const relative = profile?.relatives?.find(person => person.id === personId);
  if (!relative) return null;
  return { ...relative, id: personId, age: relative.birthDate ? ageFrom(relative.birthDate) : relative.age ?? null };
}

module.exports = { personExists, personInfo };
