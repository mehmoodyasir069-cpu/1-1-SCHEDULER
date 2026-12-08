import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { currentUsername, isApprovedUsername } from "./crm";

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    return await ctx.db.insert("users", { createdAt: Date.now() });
  },
});

/** Who is signed in and whether they have access, for the UI. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const username = await currentUsername(ctx);
    if (!username) return null;
    return { username, approved: isApprovedUsername(username) };
  },
});
