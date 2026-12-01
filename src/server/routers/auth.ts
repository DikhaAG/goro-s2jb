import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import { logAuditEvent } from "../services/auditService";
import { session } from "@/server/session/live";

// Sign-in and sign-out go through better-auth at /api/auth/*; see src/server/session/authHooks.ts.
export const authRouter = router({
  getSession: publicProcedure.query(async ({ ctx }) => {
    return ctx.user;
  }),

  me: protectedProcedure.query(async ({ ctx }) => {
    return {
      user: ctx.user,
    };
  }),

  /** The signed-in user's own account, with unit names for display. */
  profile: protectedProcedure.query(async ({ ctx }) => {
    const user = await ctx.prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: {
        username: true,
        name: true,
        role: true,
        createdAt: true,
        up3: { select: { name: true } },
        ulp: { select: { name: true } },
      },
    });
    if (!user) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Akun tidak ditemukan." });
    }
    return user;
  }),

  // Username, role, and unit stay admin-managed; a user edits only how their name is shown.
  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z
          .string()
          .trim()
          .min(2, "Nama minimal 2 karakter")
          .max(100, "Nama maksimal 100 karakter"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const updated = await ctx.prisma.user.update({
        where: { id: ctx.user.id },
        data: { name: input.name },
        select: { name: true },
      });

      await logAuditEvent({
        userId: ctx.user.id,
        action: "AUTH_PROFILE_UPDATED",
        entityType: "User",
        entityId: ctx.user.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { previousName: ctx.user.name, newName: updated.name },
      });

      return { success: true, name: updated.name };
    }),

  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(6, "Kata sandi baru minimal 6 karakter"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const headers: Headers | undefined = ctx.req?.headers;
      if (!headers) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Sesi tidak ditemukan." });
      }

      const result = await session.changeOwnPassword(
        headers,
        input.currentPassword,
        input.newPassword
      );
      if (result === "wrong_current_password") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Kata sandi saat ini salah." });
      }

      await logAuditEvent({
        userId: ctx.user.id,
        action: "AUTH_PASSWORD_CHANGED",
        entityType: "User",
        entityId: ctx.user.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      return { success: true, message: "Kata sandi berhasil diperbarui." };
    }),
});
