"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { cn } from "@/lib/utils";
import { userLoginSchema, userRegisterSchema } from "@/lib/validations/auth";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Icons } from "@/components/shared/icons";

interface UserAuthFormProps extends React.HTMLAttributes<HTMLDivElement> {
  type?: "login" | "register";
}

type LoginFormData = z.infer<typeof userLoginSchema>;
type RegisterFormData = z.infer<typeof userRegisterSchema>;

export function UserAuthForm({ className, type = "login", ...props }: UserAuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = React.useState<boolean>(false);

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(userLoginSchema),
  });

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(userRegisterSchema),
  });

  const form = type === "register" ? registerForm : loginForm;
  const { register, handleSubmit, formState: { errors } } = form as any;

  async function onLoginSubmit(data: LoginFormData) {
    setIsLoading(true);

    const result = await signIn("credentials", {
      email: data.email.toLowerCase(),
      password: data.password,
      redirect: false,
      callbackUrl: searchParams?.get("from") || "/dashboard",
    });

    setIsLoading(false);

    if (result?.error) {
      return toast.error("Invalid credentials", {
        description: "Please check your email and password.",
      });
    }

    if (result?.ok) {
      router.push(searchParams?.get("from") || "/dashboard");
      router.refresh();
    }
  }

  async function onRegisterSubmit(data: RegisterFormData) {
    setIsLoading(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          email: data.email.toLowerCase(),
          password: data.password,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setIsLoading(false);
        return toast.error("Registration failed", {
          description: result.error || "Please try again.",
        });
      }

      toast.success("Account created", {
        description: "You can now sign in with your credentials.",
      });

      // Auto sign in after registration
      const signInResult = await signIn("credentials", {
        email: data.email.toLowerCase(),
        password: data.password,
        redirect: false,
      });

      setIsLoading(false);

      if (signInResult?.ok) {
        router.push("/dashboard");
        router.refresh();
      } else {
        router.push("/login");
      }
    } catch (error) {
      setIsLoading(false);
      toast.error("Something went wrong", {
        description: "Please try again later.",
      });
    }
  }

  const onSubmit = type === "register" ? onRegisterSubmit : onLoginSubmit;

  return (
    <div className={cn("grid gap-6", className)} {...props}>
      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-4">
          {type === "register" && (
            <div className="grid gap-1">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                placeholder="John Doe"
                type="text"
                autoCapitalize="words"
                autoComplete="name"
                autoCorrect="off"
                disabled={isLoading}
                {...register("name")}
              />
              {(errors as any)?.name && (
                <p className="px-1 text-xs text-red-600">
                  {(errors as any).name.message}
                </p>
              )}
            </div>
          )}
          <div className="grid gap-1">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              placeholder="name@example.com"
              type="email"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect="off"
              disabled={isLoading}
              {...register("email")}
            />
            {errors?.email && (
              <p className="px-1 text-xs text-red-600">
                {(errors.email as any).message}
              </p>
            )}
          </div>
          <div className="grid gap-1">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              placeholder="••••••••"
              type="password"
              autoComplete={type === "register" ? "new-password" : "current-password"}
              disabled={isLoading}
              {...register("password")}
            />
            {errors?.password && (
              <p className="px-1 text-xs text-red-600">
                {(errors.password as any).message}
              </p>
            )}
          </div>
          <button className={cn(buttonVariants())} disabled={isLoading}>
            {isLoading && (
              <Icons.spinner className="mr-2 size-4 animate-spin" />
            )}
            {type === "register" ? "Create Account" : "Sign In"}
          </button>
        </div>
      </form>
    </div>
  );
}
