import {getInitials, stringToGradient} from "@/lib/utils";
import {FolderGit2} from "lucide-react";
import {HTMLAttributes} from "react";

interface ProjectAvatarProps extends HTMLAttributes<HTMLDivElement> {
    projectName: string;
    size?: "sm" | "md" | "lg";
}

export function ProjectAvatar({
                                  projectName,
                                  size = "md",
                                  className,
                                  ...props
                              }: ProjectAvatarProps) {
    const gradient = stringToGradient(projectName || "default");

    const sizeClasses = {
        sm: "w-6 h-6 text-xs",
        md: "w-8 h-8 text-sm",
        lg: "w-10 h-10 text-base",
    };


    return (
        <div
            className={`rounded-sm flex items-center justify-center text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.7)] ${sizeClasses[size]} ${className ?? ""}`}
            // darkened: white initials are hard to read on the light greens and yellows
            style={{background: `linear-gradient(rgb(0 0 0 / 0.35), rgb(0 0 0 / 0.35)), ${gradient.gradient}`}}
            title={projectName}
            {...props}
        >
            {!projectName ? (
                <FolderGit2 className="w-3 h-3"/>
            ) : (
                getInitials(projectName).toUpperCase()
            )}
        </div>
    );
} 