import { v } from "convex/values";
import { components } from "./_generated/api";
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

/**
 * Tells the sign-in page what to ask for next. Only approved emails get a
 * real answer, so this reveals nothing about anyone else.
 */
export const emailStatus = query({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    if (!isApprovedUsername(email)) return "noAccess" as const;
    const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
      username: email.trim(),
    });
    return userId ? ("hasPassword" as const) : ("needsPassword" as const);
  },
});
